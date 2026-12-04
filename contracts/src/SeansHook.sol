// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {FullMath} from "@uniswap/v4-core/src/libraries/FullMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {FixedPointMathLib} from "solmate/src/utils/FixedPointMathLib.sol";

import {ISeansHook} from "./interfaces/ISeansHook.sol";
import {IAggregatorV3} from "./interfaces/IAggregatorV3.sol";

interface IERC20Decimals {
    function decimals() external view returns (uint8);
}

/// @title Seans: a closed-session price band for one Uniswap v4 pool
/// @notice While the reference market is closed, a swap must end inside a band around the last oracle price
/// published before the close, or start outside the band and end strictly closer on the same side.
/// @dev The hook holds no tokens, has no owner and no setters, and requests no liquidity permission, so it
/// cannot veto adding or removing liquidity. The calendar is a fixed weekly window in UTC.
contract SeansHook is IHooks, ISeansHook {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    /// @notice Half-width of the band in ticks (a demo setting).
    int24 public constant BAND_TICKS = 75;
    /// @notice LP fee in hundredths of a bip while the session is open.
    uint24 public constant FEE_OPEN = 500;
    /// @notice LP fee in hundredths of a bip while the band applies.
    uint24 public constant FEE_PROTECTED = 3000;
    /// @notice Friday 22:00 UTC, as seconds after Thursday 00:00 UTC (the weekday of the Unix epoch).
    uint256 public constant CLOSE_OFFSET = 165_600;
    /// @notice Friday 22:00 UTC to Sunday 22:00 UTC.
    uint256 public constant CLOSURE_LENGTH = 172_800;
    /// @notice How many rounds `findRound` walks back from the latest one.
    uint256 public constant MAX_WALK = 8;
    /// @notice Gas given to the feed when a swap asks whether a fresh round exists.
    uint256 public constant FEED_CALL_GAS = 200_000;

    uint256 private constant WEEK = 604_800;
    uint256 private constant Q96 = 1 << 96;
    /// @dev One unit of the 8-decimal feed answer, scaled by 2^192 for the square root.
    uint256 private constant ANSWER_UNIT_X192 = 1e8 << 192;
    /// @dev Transient slot holding the pool price before a protected swap; zero when the swap is unprotected.
    bytes32 private constant START_PRICE_SLOT = 0x8f1d5a9c7e3b2f4061d8a7c5b3e9f1a2d4c6b8e0f2a4c6e8b0d2f4a6c8e0b2d4;

    /// @notice The Uniswap v4 PoolManager this hook serves.
    IPoolManager public immutable MANAGER;
    /// @notice Chainlink feed quoting currency1 in units of currency0, inverted (USD per EUR for a USDC/EURC pool).
    IAggregatorV3 public immutable FEED;
    /// @notice The only pool that may be initialized with this hook.
    PoolId public immutable POOL_ID;
    /// @notice The only account that may initialize that pool. It has no other power.
    address public immutable INITIALIZER;

    /// @dev sqrt(1.0001^-75) and sqrt(1.0001^75) as Q96 multipliers, rounded toward the inside of the band.
    uint160 private immutable K_LO;
    uint160 private immutable K_HI;

    /// @inheritdoc ISeansHook
    Frozen public frozen;

    modifier onlyPoolManager() {
        if (msg.sender != address(MANAGER)) revert NotPoolManager();
        _;
    }

    /// @param manager The PoolManager.
    /// @param feed A Chainlink feed with 8 decimals.
    /// @param currency0 Lower-address token of the pool (USDC).
    /// @param currency1 Higher-address token of the pool (EURC); must have the same decimals as `currency0`.
    /// @param tickSpacing Tick spacing of the pool.
    /// @param initializer The account allowed to initialize the pool, so that nobody else can open it first
    /// at a price of their choosing.
    constructor(
        IPoolManager manager,
        IAggregatorV3 feed,
        Currency currency0,
        Currency currency1,
        int24 tickSpacing,
        address initializer
    ) {
        Hooks.validateHookPermissions(IHooks(address(this)), getHookPermissions());

        // A key the PoolManager would refuse can never become a pool.
        if (
            Currency.unwrap(currency0) >= Currency.unwrap(currency1) || tickSpacing < TickMath.MIN_TICK_SPACING
                || tickSpacing > TickMath.MAX_TICK_SPACING
        ) revert PoolNotAllowed();
        if (initializer == address(0)) revert InitializerOnly();
        if (feed.decimals() != 8) revert UnexpectedDecimals();
        if (
            IERC20Decimals(Currency.unwrap(currency0)).decimals()
                != IERC20Decimals(Currency.unwrap(currency1)).decimals()
        ) revert UnexpectedDecimals();

        MANAGER = manager;
        FEED = feed;
        INITIALIZER = initializer;
        POOL_ID = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: tickSpacing,
            hooks: IHooks(address(this))
        }).toId();

        // getSqrtPriceAtTick rounds up, which is inward for the lower edge; subtract one unit for the upper edge.
        K_LO = TickMath.getSqrtPriceAtTick(-BAND_TICKS);
        K_HI = TickMath.getSqrtPriceAtTick(BAND_TICKS) - 1;
    }

    /// @notice The callbacks this hook uses. The deployed address must carry exactly these bits.
    function getHookPermissions() public pure returns (Hooks.Permissions memory) {
        return Hooks.Permissions({
            beforeInitialize: true,
            afterInitialize: false,
            beforeAddLiquidity: false,
            afterAddLiquidity: false,
            beforeRemoveLiquidity: false,
            afterRemoveLiquidity: false,
            beforeSwap: true,
            afterSwap: true,
            beforeDonate: false,
            afterDonate: false,
            beforeSwapReturnDelta: false,
            afterSwapReturnDelta: false,
            afterAddLiquidityReturnDelta: false,
            afterRemoveLiquidityReturnDelta: false
        });
    }

    // ----------------------------------------------------------------------------------------------------
    // Session and reference
    // ----------------------------------------------------------------------------------------------------

    /// @inheritdoc ISeansHook
    function status() external view returns (bool isProtected, uint48 closeTs, uint48 openTs) {
        (bool isProtected_, uint256 closeTs_, uint256 openTs_) = _session();
        return (isProtected_, uint48(closeTs_), uint48(openTs_));
    }

    /// @inheritdoc ISeansHook
    function freeze(uint80 roundId) external {
        (bool isProtected, uint256 closeTs,) = _session();
        if (!isProtected) revert SessionOpen();
        if (frozen.closeTs == closeTs) return;
        _freeze(roundId, closeTs);
    }

    /// @inheritdoc ISeansHook
    function findRound() public view returns (uint80 roundId) {
        uint256 closeTs = _closeTs(block.timestamp);
        uint256 updatedAt;
        (roundId,,, updatedAt,) = FEED.latestRoundData();
        for (uint256 i; updatedAt >= closeTs; ++i) {
            // A gap, a phase boundary or too long a walk leaves no proof of the last pre-close round.
            if (i == MAX_WALK || uint64(roundId) <= 1) revert ReferenceUnavailable();
            --roundId;
            (,,, updatedAt,) = FEED.getRoundData(roundId);
            if (updatedAt == 0) revert ReferenceUnavailable();
        }
    }

    /// @dev The most recent Friday 22:00 UTC at or before `ts`. It identifies the closure, so a reference frozen
    /// for an earlier closure can never be reused.
    function _closeTs(uint256 ts) private pure returns (uint256) {
        return ts - ((ts - CLOSE_OFFSET) % WEEK);
    }

    /// @dev Protected inside the closure, and after the scheduled open until the feed publishes a positive
    /// round at or after it. A reverting feed counts as "no fresh round".
    function _session() private view returns (bool isProtected, uint256 closeTs, uint256 openTs) {
        closeTs = _closeTs(block.timestamp);
        openTs = closeTs + CLOSURE_LENGTH;
        if (block.timestamp < openTs) return (true, closeTs, openTs);
        (bool ok, int256 answer, uint256 updatedAt) = _latestRound();
        isProtected = !(ok && answer > 0 && updatedAt >= openTs);
    }

    /// @dev Reads the feed's latest round without trusting the feed to behave. A revert, short return data or
    /// a call that uses up its gas all count as "no fresh round", so a broken feed leaves the band in place
    /// instead of stopping swaps. Only the first 160 bytes of the answer are copied.
    function _latestRound() private view returns (bool ok, int256 answer, uint256 updatedAt) {
        address feed = address(FEED);
        uint256 gasLimit = FEED_CALL_GAS;
        bytes4 selector = IAggregatorV3.latestRoundData.selector;
        assembly ("memory-safe") {
            let ptr := mload(0x40)
            mstore(ptr, selector)
            let success := staticcall(gasLimit, feed, ptr, 4, ptr, 160)
            if and(success, iszero(lt(returndatasize(), 160))) {
                ok := 1
                answer := mload(add(ptr, 32))
                updatedAt := mload(add(ptr, 96))
            }
        }
    }

    /// @dev Stores `roundId` as the reference of the closure that started at `closeTs`, after proving it is the
    /// last round published before the close.
    function _freeze(uint80 roundId, uint256 closeTs) private {
        (uint80 latestId,,,,) = FEED.latestRoundData();
        (, int256 answer,, uint256 updatedAt,) = FEED.getRoundData(roundId);
        if (answer <= 0 || updatedAt == 0 || updatedAt >= closeTs) revert RoundNotEligible(roundId);
        if (roundId != latestId) {
            // Same phase, and the next round in sequence was published at or after the close.
            // An empty next round reports updatedAt 0 and therefore proves nothing.
            if (roundId > latestId || (roundId >> 64) != (latestId >> 64)) revert RoundNotEligible(roundId);
            (,,, uint256 nextUpdatedAt,) = FEED.getRoundData(roundId + 1);
            if (nextUpdatedAt < closeTs) revert RoundNotEligible(roundId);
        }

        // The price conversion assumes eight decimals; a feed that changed them cannot be the reference.
        if (FEED.decimals() != 8) revert RoundNotEligible(roundId);
        (uint160 lo, uint160 hi) = _band(uint256(answer));
        // An answer so extreme that the band is empty or leaves the usable price range is rejected.
        if (lo >= hi || lo < TickMath.MIN_SQRT_PRICE || hi > TickMath.MAX_SQRT_PRICE) {
            revert RoundNotEligible(roundId);
        }
        frozen = Frozen({closeTs: uint48(closeTs), roundId: roundId, lo: lo, hi: hi});
        emit ReferenceFrozen(uint48(closeTs), roundId, answer, updatedAt, lo, hi);
    }

    /// @dev Band edges as sqrtPriceX96 for a feed answer. With equal token decimals the pool price
    /// (currency1 per currency0) is 1e8 / answer. Both edges round toward the inside of the band.
    function _band(uint256 answer) private view returns (uint160 lo, uint160 hi) {
        uint256 ratio = ANSWER_UNIT_X192 / answer;
        uint256 sqrtFloor = FixedPointMathLib.sqrt(ratio);
        uint256 ratioUp = ANSWER_UNIT_X192 % answer == 0 ? ratio : ratio + 1;
        uint256 sqrtCeil = FixedPointMathLib.sqrt(ratioUp);
        if (sqrtCeil * sqrtCeil < ratioUp) ++sqrtCeil;

        lo = uint160(FullMath.mulDivRoundingUp(sqrtCeil, K_LO, Q96));
        hi = uint160(FullMath.mulDiv(sqrtFloor, K_HI, Q96));
    }

    // ----------------------------------------------------------------------------------------------------
    // Hook callbacks in use
    // ----------------------------------------------------------------------------------------------------

    /// @notice Only the pool fixed at construction may be initialized with this hook, and only by the
    /// initializer named at construction.
    function beforeInitialize(address sender, PoolKey calldata key, uint160)
        external
        view
        onlyPoolManager
        returns (bytes4)
    {
        if (PoolId.unwrap(key.toId()) != PoolId.unwrap(POOL_ID)) revert PoolNotAllowed();
        if (sender != INITIALIZER) revert InitializerOnly();
        return IHooks.beforeInitialize.selector;
    }

    /// @notice Sets the LP fee for this swap and, when protected, records the price the swap starts from.
    /// @dev If the closure has no reference yet, the first protected swap freezes one or reverts.
    function beforeSwap(address, PoolKey calldata, SwapParams calldata, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        (bool isProtected, uint256 closeTs,) = _session();
        if (isProtected) {
            if (frozen.closeTs != closeTs) _freeze(findRound(), closeTs);
            (uint160 startPrice,,,) = MANAGER.getSlot0(POOL_ID);
            _storeStartPrice(startPrice);
        } else {
            _storeStartPrice(0);
        }

        uint24 fee = isProtected ? FEE_PROTECTED : FEE_OPEN;
        return (IHooks.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, fee | LPFeeLibrary.OVERRIDE_FEE_FLAG);
    }

    /// @notice Reverts a protected swap that ends outside the band without ending strictly closer on the same
    /// side. The PoolManager then unwinds the whole swap.
    function afterSwap(address, PoolKey calldata, SwapParams calldata, BalanceDelta, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, int128)
    {
        uint160 startPrice = _loadStartPrice();
        if (startPrice != 0) {
            _storeStartPrice(0);
            (uint160 endPrice,,,) = MANAGER.getSlot0(POOL_ID);
            uint160 lo = frozen.lo;
            uint160 hi = frozen.hi;
            if ((endPrice > hi && endPrice >= startPrice) || (endPrice < lo && endPrice <= startPrice)) {
                revert OutsideBand(startPrice, endPrice, lo, hi);
            }
        }
        return (IHooks.afterSwap.selector, 0);
    }

    function _storeStartPrice(uint160 price) private {
        assembly ("memory-safe") {
            tstore(START_PRICE_SLOT, price)
        }
    }

    function _loadStartPrice() private view returns (uint160 price) {
        assembly ("memory-safe") {
            price := tload(START_PRICE_SLOT)
        }
    }

    // ----------------------------------------------------------------------------------------------------
    // Callbacks without a permission bit. The PoolManager never calls them.
    // ----------------------------------------------------------------------------------------------------

    function afterInitialize(address, PoolKey calldata, uint160, int24) external pure returns (bytes4) {
        revert HookNotImplemented();
    }

    function beforeAddLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterAddLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeRemoveLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterRemoveLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        revert HookNotImplemented();
    }
}
