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
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {FixedPointMathLib} from "solmate/src/utils/FixedPointMathLib.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {IV4Quoter} from "v4-periphery/src/interfaces/IV4Quoter.sol";
import {Actions} from "v4-periphery/src/libraries/Actions.sol";
import {QuoterRevert} from "v4-periphery/src/libraries/QuoterRevert.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";
import {IAllowanceTransfer} from "permit2/src/interfaces/IAllowanceTransfer.sol";

import {SeansHook} from "../src/SeansHook.sol";
import {ISeansHook} from "../src/interfaces/ISeansHook.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";

interface IERC20Like {
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @notice The organizers' swap router on Fuji (exact input, one pool, caller pays through ERC-20 approval).
interface IOrganizerRouter {
    struct ExactInputSingleParams {
        PoolKey key;
        bool zeroForOne;
        uint128 amountIn;
        uint128 amountOutMinimum;
        address recipient;
        uint256 deadline;
        bytes hookData;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256);
}

/// @notice Seans against the contracts that are live on Avalanche Fuji: the organizers' PoolManager, swap
/// router, PositionManager and quoter, Circle's USDC and EURC, and the Chainlink EUR/USD feed.
/// @dev Pinned to a block on Friday 2026-12-04 18:04 UTC: the session is open and round 965 is the feed's latest.
contract SeansForkTest is Test {
    using StateLibrary for IPoolManager;

    uint256 internal constant FORK_BLOCK = 62_099_874;
    uint256 internal constant CLOSE = 1_796_421_600; // Friday 2026-12-04 22:00:00 UTC
    uint256 internal constant PREVIOUS_CLOSE = CLOSE - 604_800; // Friday 2026-11-27 22:00:00 UTC
    uint80 internal constant PHASE = uint80(1) << 64;
    uint160 internal constant HOOK_FLAGS = 0x20C0;
    bytes32 internal constant SWAP_TOPIC = keccak256("Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)");

    IPoolManager internal constant MANAGER = IPoolManager(0x908fEB9E2B24b6ef4DE9FA377740214f770B4472);
    IOrganizerRouter internal constant ROUTER = IOrganizerRouter(0x58C4Ac39F853dEC20fCfb95CFb6A837801783D84);
    IPositionManager internal constant POSM = IPositionManager(0x08Ee70759839fDCf0eC783768572fcF8728229F3);
    IV4Quoter internal constant QUOTER = IV4Quoter(0x2662b148559b8dCb86fC58C4C41583734E227730);
    IAllowanceTransfer internal constant PERMIT2 = IAllowanceTransfer(0x000000000022D473030F116dDEE9F6B43aC78BA3);
    IAggregatorV3 internal constant FEED = IAggregatorV3(0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0);
    address internal constant USDC = 0x5425890298aed601595a70AB815c96711a31Bc65;
    address internal constant EURC = 0x5E44db7996c682E92a960b65AC713a54AD815c6B;

    uint256 internal constant LIQUIDITY = 1e9;

    SeansHook internal hook;
    PoolKey internal key;
    uint256 internal tokenId;
    int24 internal referenceTick;

    function setUp() public {
        vm.createSelectFork("fuji", FORK_BLOCK);

        hook = _deployHook(address(this));

        key = PoolKey({
            currency0: Currency.wrap(USDC),
            currency1: Currency.wrap(EURC),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 1,
            hooks: IHooks(address(hook))
        });

        // Start the pool at the oracle price.
        (, int256 answer,,,) = FEED.latestRoundData();
        uint160 sqrtPrice = uint160(FixedPointMathLib.sqrt((uint256(1e8) << 192) / uint256(answer)));
        referenceTick = TickMath.getTickAtSqrtPrice(sqrtPrice);
        MANAGER.initialize(key, sqrtPrice);

        deal(USDC, address(this), 1_000e6);
        deal(EURC, address(this), 1_000e6);
        IERC20Like(USDC).approve(address(ROUTER), type(uint256).max);
        IERC20Like(EURC).approve(address(ROUTER), type(uint256).max);
        IERC20Like(USDC).approve(address(PERMIT2), type(uint256).max);
        IERC20Like(EURC).approve(address(PERMIT2), type(uint256).max);
        PERMIT2.approve(USDC, address(POSM), type(uint160).max, type(uint48).max);
        PERMIT2.approve(EURC, address(POSM), type(uint160).max, type(uint48).max);

        tokenId = _mint(LIQUIDITY);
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

    function _mint(uint256 liquidity) internal returns (uint256 id) {
        bytes memory actions = abi.encodePacked(uint8(Actions.MINT_POSITION), uint8(Actions.SETTLE_PAIR));
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(
            key,
            referenceTick - 1500,
            referenceTick + 1500,
            liquidity,
            type(uint128).max,
            type(uint128).max,
            address(this),
            bytes("")
        );
        params[1] = abi.encode(key.currency0, key.currency1);
        id = POSM.nextTokenId();
        POSM.modifyLiquidities(abi.encode(actions, params), block.timestamp + 60);
    }

    function _decrease(uint256 liquidity) internal {
        bytes memory actions = abi.encodePacked(uint8(Actions.DECREASE_LIQUIDITY), uint8(Actions.TAKE_PAIR));
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(tokenId, liquidity, uint128(0), uint128(0), bytes(""));
        params[1] = abi.encode(key.currency0, key.currency1, address(this));
        POSM.modifyLiquidities(abi.encode(actions, params), block.timestamp + 60);
    }

    function _swap(bool zeroForOne, uint128 amountIn) internal returns (uint256) {
        return ROUTER.exactInputSingle(
            IOrganizerRouter.ExactInputSingleParams({
                key: key,
                zeroForOne: zeroForOne,
                amountIn: amountIn,
                amountOutMinimum: 1,
                recipient: address(this),
                deadline: block.timestamp + 60,
                hookData: ""
            })
        );
    }

    /// @dev Runs a swap that must fail and returns the hook's own error, unwrapped from the PoolManager's.
    function _swapExpectingHookError(bool zeroForOne, uint128 amountIn, bytes4 callback)
        internal
        returns (bytes memory reason)
    {
        try ROUTER.exactInputSingle(
            IOrganizerRouter.ExactInputSingleParams({
                key: key,
                zeroForOne: zeroForOne,
                amountIn: amountIn,
                amountOutMinimum: 1,
                recipient: address(this),
                deadline: block.timestamp + 60,
                hookData: ""
            })
        ) {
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

    function _lastSwapFee(Vm.Log[] memory logs) internal pure returns (uint24 fee) {
        bool found;
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter == address(MANAGER) && logs[i].topics[0] == SWAP_TOPIC) {
                (,,,,, fee) = abi.decode(logs[i].data, (int128, int128, uint160, uint128, int24, uint24));
                found = true;
            }
        }
        require(found, "no Swap event");
    }

    function _enterClosure() internal {
        vm.warp(CLOSE + 1 hours);
        hook.freeze(hook.findRound());
    }

    // ------------------------------------------------------------------ pool launch

    function testFork_RevertWhen_someoneElseInitializesThePool() public {
        // A hook whose initializer is another account: this contract cannot open its pool first.
        SeansHook other = _deployHook(address(0xA11CE));
        PoolKey memory otherKey = key;
        otherKey.hooks = IHooks(address(other));

        try MANAGER.initialize(otherKey, TickMath.getSqrtPriceAtTick(0)) {
            revert("initialization should have been refused");
        } catch (bytes memory err) {
            assertEq(bytes4(err), CustomRevert.WrappedError.selector);
            (address target, bytes4 selector, bytes memory reason,) =
                abi.decode(_stripSelector(err), (address, bytes4, bytes, bytes));
            assertEq(target, address(other));
            assertEq(selector, IHooks.beforeInitialize.selector);
            assertEq(bytes4(reason), ISeansHook.InitializerOnly.selector);
        }

        vm.prank(address(0xA11CE));
        MANAGER.initialize(otherKey, TickMath.getSqrtPriceAtTick(0));
    }

    // ------------------------------------------------------------------ swaps through the organizer router

    function testFork_openSessionSwap_feeIs500_noBand() public {
        (bool isProtected,,) = hook.status();
        assertFalse(isProtected);

        vm.recordLogs();
        _swap(true, 10e6); // large enough to leave the band; nothing applies while the session is open
        assertEq(_lastSwapFee(vm.getRecordedLogs()), 500);
    }

    function testFork_inBandSwapPasses_feeIs3000() public {
        _enterClosure();

        vm.recordLogs();
        assertGt(_swap(true, 1e6), 0);
        assertEq(_lastSwapFee(vm.getRecordedLogs()), 3000);
    }

    function testFork_RevertWhen_swapEndsOutsideBand() public {
        _enterClosure();
        bytes memory reason = _swapExpectingHookError(true, 10e6, IHooks.afterSwap.selector);
        assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
    }

    function testFork_correctiveSwapOutsideBandPasses() public {
        _swap(true, 10e6); // while open: push the pool below the band
        _enterClosure();

        // Still outside the band afterwards, but closer: allowed.
        assertGt(_swap(false, 1e6), 0);
        // Moving further out is refused.
        bytes memory reason = _swapExpectingHookError(true, 1e6, IHooks.afterSwap.selector);
        assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
        // Jumping through the band to the other side is refused.
        reason = _swapExpectingHookError(false, 30e6, IHooks.afterSwap.selector);
        assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
    }

    function testFork_hookHoldsNoTokensAfterSwaps() public {
        _swap(true, 5e6);
        _enterClosure();
        _swap(false, 2e6);
        assertEq(IERC20Like(USDC).balanceOf(address(hook)), 0);
        assertEq(IERC20Like(EURC).balanceOf(address(hook)), 0);
    }

    function testFork_swapFilledExactlyToTheBandEdgePasses_oneUnitBeyondReverts() public {
        // The organizer router has no price limit, so this uses Uniswap's own test router to stop a swap at
        // an exact price on the real PoolManager.
        PoolSwapTest swapper = new PoolSwapTest(MANAGER);
        IERC20Like(USDC).approve(address(swapper), type(uint256).max);
        IERC20Like(EURC).approve(address(swapper), type(uint256).max);
        PoolSwapTest.TestSettings memory settings = PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false});
        _enterClosure();
        (,, uint160 lo, uint160 hi) = hook.frozen();

        swapper.swap(key, SwapParams({zeroForOne: false, amountSpecified: -100e6, sqrtPriceLimitX96: hi}), settings, "");
        (uint160 price,,,) = MANAGER.getSlot0(hook.POOL_ID());
        assertEq(price, hi, "filled up to the upper edge");

        swapper.swap(key, SwapParams({zeroForOne: true, amountSpecified: -100e6, sqrtPriceLimitX96: lo}), settings, "");
        (price,,,) = MANAGER.getSlot0(hook.POOL_ID());
        assertEq(price, lo, "filled down to the lower edge");

        try swapper.swap(
            key, SwapParams({zeroForOne: true, amountSpecified: -100e6, sqrtPriceLimitX96: lo - 1}), settings, ""
        ) {
            revert("one unit beyond the edge should have been refused");
        } catch (bytes memory err) {
            bytes memory reason = _unwrapHookError(err, IHooks.afterSwap.selector);
            assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
        }

        assertGt(_swap(false, 1e6), 0); // the pool keeps working after the refusal
    }

    // ------------------------------------------------------------------ the organizer quoter

    function testFork_quoterPreviewsARefusal() public {
        _enterClosure();

        (uint256 amountOut,) = QUOTER.quoteExactInputSingle(
            IV4Quoter.QuoteExactSingleParams({poolKey: key, zeroForOne: true, exactAmount: 1e6, hookData: ""})
        );
        assertGt(amountOut, 0);

        try QUOTER.quoteExactInputSingle(
            IV4Quoter.QuoteExactSingleParams({poolKey: key, zeroForOne: true, exactAmount: 10e6, hookData: ""})
        ) {
            revert("quote should have been refused");
        } catch (bytes memory err) {
            assertEq(bytes4(err), QuoterRevert.UnexpectedRevertBytes.selector);
            bytes memory wrapped = abi.decode(_stripSelector(err), (bytes));
            bytes memory reason = _unwrapHookError(wrapped, IHooks.afterSwap.selector);
            assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
        }
    }

    // ------------------------------------------------------------------ liquidity through the PositionManager

    function testFork_liquidityRemovalWorksWhileProtected() public {
        _enterClosure();
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(address(this));
        uint256 eurcBefore = IERC20Like(EURC).balanceOf(address(this));

        _decrease(LIQUIDITY / 2);

        assertEq(POSM.getPositionLiquidity(tokenId), LIQUIDITY / 2);
        assertGt(IERC20Like(USDC).balanceOf(address(this)), usdcBefore);
        assertGt(IERC20Like(EURC).balanceOf(address(this)), eurcBefore);
    }

    function testFork_liquidityRemovalWorksWhenReferenceUnavailable() public {
        // Inside last week's closure the walk back from today's latest round is too long, so no reference
        // can be established: swaps stop, and liquidity can still leave.
        vm.warp(PREVIOUS_CLOSE + 14 hours);
        bytes memory reason = _swapExpectingHookError(true, 1e6, IHooks.beforeSwap.selector);
        assertEq(bytes4(reason), ISeansHook.ReferenceUnavailable.selector);

        _decrease(LIQUIDITY);
        assertEq(POSM.getPositionLiquidity(tokenId), 0);
    }

    function testFork_liquidityCanBeAddedWhileProtected() public {
        _enterClosure();
        uint256 id = _mint(LIQUIDITY / 10);
        assertEq(POSM.getPositionLiquidity(id), LIQUIDITY / 10);
    }

    // ------------------------------------------------------------------ the live feed

    function testFork_freeze_latestRoundBeforeTonightsClose() public {
        vm.warp(CLOSE + 1 hours);
        uint80 roundId = hook.findRound();
        assertEq(roundId, PHASE + 965);
        hook.freeze(roundId);

        (uint48 closeTs, uint80 frozenRound, uint160 lo, uint160 hi) = hook.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(frozenRound, PHASE + 965);
        assertLt(lo, hi);
    }

    function testFork_freeze_lastWeeksClosure_acceptsOnly953() public {
        // 27 November: round 953 was published at 15:48 UTC, before the close. Rounds 954 and 955 were
        // heartbeats inside the closure. Round 952 has a successor that also predates the close.
        vm.warp(PREVIOUS_CLOSE + 14 hours);

        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 954));
        hook.freeze(PHASE + 954);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 952));
        hook.freeze(PHASE + 952);

        hook.freeze(PHASE + 953);
        (uint48 closeTs, uint80 frozenRound,,) = hook.frozen();
        assertEq(closeTs, PREVIOUS_CLOSE);
        assertEq(frozenRound, PHASE + 953);
    }
}
