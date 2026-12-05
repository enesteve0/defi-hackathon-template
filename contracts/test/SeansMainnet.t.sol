// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, Vm} from "forge-std/Test.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {CustomRevert} from "@uniswap/v4-core/src/libraries/CustomRevert.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {FixedPointMathLib} from "solmate/src/utils/FixedPointMathLib.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";

import {SeansHook} from "../src/SeansHook.sol";
import {ISeansHook} from "../src/interfaces/ISeansHook.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";

interface IERC20Like {
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function decimals() external view returns (uint8);
}

/// @notice Seans against the contracts that are live on Avalanche C-Chain mainnet: the Uniswap v4 PoolManager,
/// Circle's USDC and EURC, and the Chainlink EUR/USD feed.
/// @dev Nothing is deployed on mainnet. The hook, its pool and two Uniswap test routers exist only inside the fork,
/// so the test depends on the PoolManager, the two tokens and the feed, and on nothing else.
/// Pinned to a block on Saturday 2026-12-05 at 01:00:00 UTC, three hours into the weekend closure: the hook is
/// protected by the chain's own clock, and the clock is never moved.
contract SeansMainnetForkTest is Test {
    using StateLibrary for IPoolManager;
    using PoolIdLibrary for PoolKey;

    uint256 internal constant FORK_BLOCK = 102_239_798;
    uint256 internal constant FORK_TIMESTAMP = 1_796_432_400; // Saturday 2026-12-05 01:00:00 UTC
    uint256 internal constant CLOSE = 1_796_421_600; // Friday 2026-12-04 22:00:00 UTC
    uint256 internal constant OPEN = CLOSE + 172_800; // Sunday 2026-12-06 22:00:00 UTC
    /// @dev Round 4592 of the feed's phase 2: the feed's latest round at the fork block and the last one
    /// published before the close.
    uint80 internal constant LAST_ROUND = (uint80(2) << 64) + 4592;
    uint160 internal constant HOOK_FLAGS = 0x20C0;
    bytes32 internal constant SWAP_TOPIC =
        keccak256("Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)");

    IPoolManager internal constant MANAGER = IPoolManager(0x06380C0e0912312B5150364B9DC4542BA0DbBc85);
    IAggregatorV3 internal constant FEED = IAggregatorV3(0x192f2DBA961Bb0277520C082d6bfa87D5961333E);
    address internal constant USDC = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
    address internal constant EURC = 0xC891EB4cbdEFf6e073e859e987815Ed1505c2ACD;
    /// @dev The USDC/EURC pool that already trades on this PoolManager without a hook (fee 0.30%, tick spacing 60).
    PoolId internal constant LIVE_POOL_ID =
        PoolId.wrap(0x921cf0c62ffa5d194fd9af7b02804109b267f6f12952cdc9b7299d965cdd3592);

    // The band that round 4592 gives: 75 ticks either side of 1 / 1.08270 EURC per USDC.
    uint160 internal constant BAND_LO = 75857232182700734276020377443;
    uint160 internal constant BAND_HI = 76428271593756837936173064284;

    uint256 internal constant LIQUIDITY = 1e9;
    int24 internal constant RANGE = 1500;

    SeansHook internal hook;
    PoolKey internal key;
    PoolId internal poolId;
    PoolModifyLiquidityTest internal liquidityRouter;
    PoolSwapTest internal swapRouter;
    int24 internal referenceTick;

    function setUp() public {
        vm.createSelectFork("avalanche", FORK_BLOCK);

        hook = _deployHook(address(this));

        key = PoolKey({
            currency0: Currency.wrap(USDC),
            currency1: Currency.wrap(EURC),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 1,
            hooks: IHooks(address(hook))
        });
        poolId = key.toId();

        // Uniswap's own test routers, deployed inside the fork in place of the mainnet PositionManager and router.
        liquidityRouter = new PoolModifyLiquidityTest(MANAGER);
        swapRouter = new PoolSwapTest(MANAGER);

        // This contract is the liquidity provider and the trader. Its tokens exist only on the fork.
        deal(USDC, address(this), 1_000e6);
        deal(EURC, address(this), 1_000e6);
        IERC20Like(USDC).approve(address(liquidityRouter), type(uint256).max);
        IERC20Like(EURC).approve(address(liquidityRouter), type(uint256).max);
        IERC20Like(USDC).approve(address(swapRouter), type(uint256).max);
        IERC20Like(EURC).approve(address(swapRouter), type(uint256).max);
    }

    // ------------------------------------------------------------------ helpers

    function _deployHook(address initializer) internal returns (SeansHook deployed) {
        bytes memory args =
            abi.encode(MANAGER, FEED, Currency.wrap(USDC), Currency.wrap(EURC), int24(1), initializer);
        (address expected, bytes32 salt) =
            HookMiner.find(address(this), HOOK_FLAGS, type(SeansHook).creationCode, args);
        deployed = new SeansHook{salt: salt}(MANAGER, FEED, Currency.wrap(USDC), Currency.wrap(EURC), 1, initializer);
        assertEq(address(deployed), expected);
    }

    /// @dev Opens the pool at the price of the last round before the close, which is the centre of the band, and
    /// adds liquidity 1500 ticks either side of it.
    function _openPool() internal {
        (, int256 answer,,,) = FEED.getRoundData(hook.findRound());
        uint160 sqrtPrice = uint160(FixedPointMathLib.sqrt((uint256(1e8) << 192) / uint256(answer)));
        referenceTick = TickMath.getTickAtSqrtPrice(sqrtPrice);
        MANAGER.initialize(key, sqrtPrice);
        liquidityRouter.modifyLiquidity(key, _position(int256(LIQUIDITY)), "");
    }

    function _position(int256 liquidityDelta) internal view returns (ModifyLiquidityParams memory) {
        return ModifyLiquidityParams({
            tickLower: referenceTick - RANGE,
            tickUpper: referenceTick + RANGE,
            liquidityDelta: liquidityDelta,
            salt: bytes32(0)
        });
    }

    /// @dev Inside the PoolManager the position belongs to the liquidity router, not to this contract.
    function _positionLiquidity() internal view returns (uint128 liquidity) {
        (liquidity,,) = MANAGER.getPositionInfo(
            poolId, address(liquidityRouter), referenceTick - RANGE, referenceTick + RANGE, bytes32(0)
        );
    }

    function _slot0() internal view returns (uint160 price, int24 tick) {
        (price, tick,,) = MANAGER.getSlot0(poolId);
    }

    /// @dev An exact-input swap with no price limit of its own: only the hook can stop it.
    function _exactInput(bool zeroForOne, uint128 amountIn) internal pure returns (SwapParams memory) {
        return SwapParams({
            zeroForOne: zeroForOne,
            amountSpecified: -int256(uint256(amountIn)),
            sqrtPriceLimitX96: zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
        });
    }

    function _settings() internal pure returns (PoolSwapTest.TestSettings memory) {
        return PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false});
    }

    function _swap(bool zeroForOne, uint128 amountIn) internal returns (BalanceDelta) {
        return swapRouter.swap(key, _exactInput(zeroForOne, amountIn), _settings(), "");
    }

    /// @dev Runs a swap that must fail and returns the hook's own error, unwrapped from the PoolManager's.
    function _swapExpectingHookError(bool zeroForOne, uint128 amountIn, bytes4 callback)
        internal
        returns (bytes memory reason)
    {
        try swapRouter.swap(key, _exactInput(zeroForOne, amountIn), _settings(), "") {
            revert("swap should have been refused");
        } catch (bytes memory err) {
            reason = _unwrapHookError(err, callback);
        }
    }

    function _unwrapHookError(bytes memory err, bytes4 callback) internal view returns (bytes memory reason) {
        assertEq(bytes4(err), CustomRevert.WrappedError.selector, "not a wrapped hook error");
        address target;
        bytes4 selector;
        bytes memory details;
        (target, selector, reason, details) = abi.decode(_stripSelector(err), (address, bytes4, bytes, bytes));
        assertEq(target, address(hook));
        assertEq(selector, callback);
        assertEq(bytes4(details), Hooks.HookCallFailed.selector);
    }

    function _stripSelector(bytes memory data) internal pure returns (bytes memory out) {
        out = new bytes(data.length - 4);
        for (uint256 i; i < out.length; ++i) {
            out[i] = data[i + 4];
        }
    }

    /// @dev The fee in the PoolManager's last `Swap` event for the hook's pool.
    function _lastSwapFee(Vm.Log[] memory logs) internal view returns (uint24 fee) {
        bool found;
        for (uint256 i; i < logs.length; ++i) {
            if (
                logs[i].emitter == address(MANAGER) && logs[i].topics[0] == SWAP_TOPIC
                    && logs[i].topics[1] == PoolId.unwrap(poolId)
            ) {
                (,,,,, fee) = abi.decode(logs[i].data, (int128, int128, uint160, uint128, int24, uint24));
                found = true;
            }
        }
        require(found, "no Swap event");
    }

    // ------------------------------------------------------------------ what is on mainnet

    function testFork_mainnet_infrastructureIsWhatTheHookNeeds() public view {
        // Avalanche C-Chain at the pinned block. The time is the block's own: nothing is warped.
        assertEq(block.chainid, 43114);
        assertEq(block.number, FORK_BLOCK);
        assertEq(block.timestamp, FORK_TIMESTAMP);

        // What the constructor asks of the feed and the tokens, in the same orientation as on Fuji.
        assertEq(FEED.decimals(), 8);
        assertEq(IERC20Like(USDC).decimals(), 6);
        assertEq(IERC20Like(EURC).decimals(), 6);
        assertLt(uint160(USDC), uint160(EURC));

        // The PoolManager already holds a USDC/EURC pool with a price, and its id is the hash of a key made of
        // these two addresses: they are the tokens that trade on mainnet.
        PoolKey memory liveKey = PoolKey({
            currency0: Currency.wrap(USDC),
            currency1: Currency.wrap(EURC),
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(0))
        });
        assertEq(PoolId.unwrap(liveKey.toId()), PoolId.unwrap(LIVE_POOL_ID));
        (uint160 livePrice,,,) = MANAGER.getSlot0(LIVE_POOL_ID);
        assertGt(livePrice, 0);

        // The hook deployed in the fork: its address carries exactly the bits for beforeInitialize, beforeSwap
        // and afterSwap, and it is bound to the mainnet PoolManager, the mainnet feed and one pool.
        assertEq(uint160(address(hook)) & Hooks.ALL_HOOK_MASK, HOOK_FLAGS);
        assertEq(address(hook.MANAGER()), address(MANAGER));
        assertEq(address(hook.FEED()), address(FEED));
        assertEq(hook.INITIALIZER(), address(this));
        assertEq(PoolId.unwrap(hook.POOL_ID()), PoolId.unwrap(poolId));

        // Protected by the chain's own clock, inside this weekend's closure.
        (bool isProtected, uint48 closeTs, uint48 openTs) = hook.status();
        assertTrue(isProtected);
        assertEq(closeTs, CLOSE);
        assertEq(openTs, OPEN);
    }

    // ------------------------------------------------------------------ the live feed

    function testFork_mainnet_freezeStoresTheLastRoundBeforeTheClose() public {
        // Round 4592 is still the feed's latest round, so nothing has to be walked back.
        uint80 roundId = hook.findRound();
        assertEq(roundId, LAST_ROUND);

        // It answered 1.08270 USD per EUR on Friday 2026-12-04 at 18:01:41 UTC, before the close.
        (, int256 answer,, uint256 updatedAt,) = FEED.getRoundData(roundId);
        assertEq(answer, 108_270_000);
        assertEq(updatedAt, 1_796_407_301);
        assertLt(updatedAt, CLOSE);

        // The round before it is refused: its successor was also published before the close.
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, LAST_ROUND - 1));
        hook.freeze(LAST_ROUND - 1);

        hook.freeze(roundId);
        (uint48 closeTs, uint80 frozenRound, uint160 lo, uint160 hi) = hook.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(frozenRound, LAST_ROUND);
        assertGt(lo, 0);
        assertLt(lo, hi);
        assertEq(lo, BAND_LO);
        assertEq(hi, BAND_HI);
        assertEq(TickMath.getTickAtSqrtPrice(lo), -870);
        assertEq(TickMath.getTickAtSqrtPrice(hi), -720);

        // The hookless USDC/EURC pool on the same PoolManager stood at tick -754 at this block, inside that band:
        // the reference has the orientation and the scale of the price the market itself trades at.
        (uint160 livePrice, int24 liveTick,,) = MANAGER.getSlot0(LIVE_POOL_ID);
        assertEq(liveTick, -754);
        assertGe(livePrice, lo);
        assertLe(livePrice, hi);

        // A second freeze in the same closure changes nothing, whichever round it names.
        hook.freeze(LAST_ROUND - 1);
        (uint48 closeTsAfter, uint80 roundAfter, uint160 loAfter, uint160 hiAfter) = hook.frozen();
        assertEq(closeTsAfter, closeTs);
        assertEq(roundAfter, frozenRound);
        assertEq(loAfter, lo);
        assertEq(hiAfter, hi);
    }

    // ------------------------------------------------------------------ swaps through Uniswap's test router

    function testFork_mainnet_inBandSwapPasses_feeIs3000() public {
        _openPool();
        (uint160 startPrice, int24 startTick) = _slot0();
        assertEq(startTick, -795);
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(address(this));
        uint256 eurcBefore = IERC20Like(EURC).balanceOf(address(this));

        // Nothing is frozen yet: the first protected swap stores the reference itself.
        (uint48 closeTs,,,) = hook.frozen();
        assertEq(closeTs, 0);

        vm.recordLogs();
        BalanceDelta delta = _swap(true, 1e6);
        assertEq(_lastSwapFee(vm.getRecordedLogs()), 3000);

        // 1 USDC buys 0.919964 EURC at the closed-session fee.
        assertEq(delta.amount0(), -1e6);
        assertEq(delta.amount1(), 919_964);
        assertEq(usdcBefore - IERC20Like(USDC).balanceOf(address(this)), 1e6);
        assertEq(IERC20Like(EURC).balanceOf(address(this)) - eurcBefore, 919_964);

        uint80 roundId;
        uint160 lo;
        uint160 hi;
        (closeTs, roundId, lo, hi) = hook.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(roundId, LAST_ROUND);
        assertEq(lo, BAND_LO);
        assertEq(hi, BAND_HI);

        // The sale moved the pool from tick -795 to tick -814, still inside the band.
        (uint160 price, int24 tick) = _slot0();
        assertLt(price, startPrice);
        assertGe(price, lo);
        assertLe(price, hi);
        assertEq(tick, -814);
    }

    function testFork_mainnet_RevertWhen_swapWouldLeaveTheBand() public {
        _openPool();
        hook.freeze(hook.findRound());
        (,, uint160 lo, uint160 hi) = hook.frozen();
        (uint160 priceBefore,) = _slot0();
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(address(this));
        uint256 eurcBefore = IERC20Like(EURC).balanceOf(address(this));

        // Ten times the sale that passes would end below the band.
        bytes memory reason = _swapExpectingHookError(true, 10e6, IHooks.afterSwap.selector);
        assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);

        // The hook reports where the sale started, where it would have ended, and the stored band.
        (uint160 startPrice, uint160 endPrice, uint160 reportedLo, uint160 reportedHi) =
            abi.decode(_stripSelector(reason), (uint160, uint160, uint160, uint160));
        assertEq(startPrice, priceBefore);
        assertLt(endPrice, lo);
        assertEq(reportedLo, lo);
        assertEq(reportedHi, hi);

        // The same size in the other direction would end above the band.
        reason = _swapExpectingHookError(false, 10e6, IHooks.afterSwap.selector);
        assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
        (, endPrice,,) = abi.decode(_stripSelector(reason), (uint160, uint160, uint160, uint160));
        assertGt(endPrice, hi);

        // The refused swaps moved nothing.
        (uint160 priceAfter,) = _slot0();
        assertEq(priceAfter, priceBefore);
        assertEq(IERC20Like(USDC).balanceOf(address(this)), usdcBefore);
        assertEq(IERC20Like(EURC).balanceOf(address(this)), eurcBefore);
    }

    // ------------------------------------------------------------------ liquidity through Uniswap's test router

    function testFork_mainnet_liquidityRemovalWorksWhileProtected() public {
        _openPool();
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);
        assertEq(_positionLiquidity(), LIQUIDITY);
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(address(this));
        uint256 eurcBefore = IERC20Like(EURC).balanceOf(address(this));

        liquidityRouter.modifyLiquidity(key, _position(-int256(LIQUIDITY / 2)), "");

        assertEq(_positionLiquidity(), LIQUIDITY / 2);
        // The position spans the current price, so both tokens come back.
        assertGt(IERC20Like(USDC).balanceOf(address(this)), usdcBefore);
        assertGt(IERC20Like(EURC).balanceOf(address(this)), eurcBefore);

        // The rest can leave as well.
        liquidityRouter.modifyLiquidity(key, _position(-int256(LIQUIDITY / 2)), "");
        assertEq(_positionLiquidity(), 0);
        assertEq(MANAGER.getLiquidity(poolId), 0);
    }
}
