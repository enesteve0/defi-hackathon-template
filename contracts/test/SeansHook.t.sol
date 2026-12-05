// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {FixedPointMathLib} from "solmate/src/utils/FixedPointMathLib.sol";

import {SeansHook} from "../src/SeansHook.sol";
import {ISeansHook} from "../src/interfaces/ISeansHook.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";
import {MockFeed, FakeManager, TokenWithDecimals} from "./utils/Mocks.sol";

/// @notice Unit tests for the session calendar, the reference freeze and the band rule. The PoolManager is
/// replaced by a stand-in that only reports a pool price, so each test controls the price a swap starts from
/// and ends at. Swaps through the real PoolManager are covered by the fork tests.
contract SeansHookTest is Test {
    uint256 internal constant CLOSE = 1_796_421_600; // Friday 2026-12-04 22:00:00 UTC
    uint256 internal constant OPEN = CLOSE + 172_800; // Sunday 2026-12-06 22:00:00 UTC
    uint256 internal constant WEEK = 604_800;
    uint256 internal constant Q96 = 1 << 96;
    uint80 internal constant PHASE = uint80(1) << 64;
    int256 internal constant ANSWER = 1.08362e8;
    uint160 internal constant HOOK_FLAGS = 0x20C0; // beforeInitialize | beforeSwap | afterSwap

    MockFeed internal feed;
    FakeManager internal manager;
    SeansHook internal hook;
    PoolKey internal key;
    address internal token0;
    address internal token1;

    SwapParams internal swapParams = SwapParams({zeroForOne: true, amountSpecified: -1, sqrtPriceLimitX96: 0});

    function setUp() public {
        feed = new MockFeed();
        manager = new FakeManager();
        address a = address(new TokenWithDecimals(6));
        address b = address(new TokenWithDecimals(6));
        (token0, token1) = a < b ? (a, b) : (b, a);

        hook = _deployHook(address(uint160(0xBEEF << 100) | HOOK_FLAGS), token0, token1);
        key = PoolKey({
            currency0: Currency.wrap(token0),
            currency1: Currency.wrap(token1),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 1,
            hooks: IHooks(address(hook))
        });

        // An ordinary Friday: round 10 was published eight hours before the close.
        feed.setRound(PHASE + 10, ANSWER, CLOSE - 8 hours);
        vm.warp(CLOSE - 1 hours);
    }

    // ------------------------------------------------------------------ helpers

    function _deployHook(address target, address t0, address t1) internal returns (SeansHook) {
        deployCodeTo("SeansHook.sol:SeansHook", _args(t0, t1, 1), target);
        return SeansHook(target);
    }

    /// @dev Constructor arguments with this test contract as the pool's initializer.
    function _args(address t0, address t1, int24 spacing) internal view returns (bytes memory) {
        return abi.encode(
            IPoolManager(address(manager)),
            IAggregatorV3(address(feed)),
            Currency.wrap(t0),
            Currency.wrap(t1),
            spacing,
            address(this)
        );
    }

    /// @dev One swap as the PoolManager would run it: both callbacks inside a single call.
    function _swap(uint160 startPrice, uint160 endPrice) internal returns (uint24 fee) {
        return manager.swap(hook, key, swapParams, startPrice, endPrice);
    }

    function _expectOutsideBand(uint160 startPrice, uint160 endPrice) internal {
        (,, uint160 lo, uint160 hi) = hook.frozen();
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.OutsideBand.selector, startPrice, endPrice, lo, hi));
        manager.swap(hook, key, swapParams, startPrice, endPrice);
    }

    /// @dev Enters the closure and freezes round 10. Returns the band edges and a price in the middle.
    function _protectedBand() internal returns (uint160 lo, uint160 hi, uint160 mid) {
        vm.warp(CLOSE + 1 hours);
        hook.freeze(PHASE + 10);
        (,, lo, hi) = hook.frozen();
        mid = uint160((uint256(lo) + hi) / 2);
    }

    function _refSqrt(int256 answer) internal pure returns (uint160) {
        return uint160(FixedPointMathLib.sqrt((uint256(1e8) << 192) / uint256(answer)));
    }

    // ------------------------------------------------------------------ access control

    function test_permissionsMatchAddressBits() public view {
        assertEq(uint160(address(hook)) & Hooks.ALL_HOOK_MASK, HOOK_FLAGS);
        Hooks.Permissions memory p = hook.getHookPermissions();
        assertTrue(p.beforeInitialize && p.beforeSwap && p.afterSwap);
        assertFalse(p.afterInitialize || p.beforeAddLiquidity || p.afterAddLiquidity);
        assertFalse(p.beforeRemoveLiquidity || p.afterRemoveLiquidity);
        assertFalse(p.beforeDonate || p.afterDonate);
        assertFalse(p.beforeSwapReturnDelta || p.afterSwapReturnDelta);
        assertFalse(p.afterAddLiquidityReturnDelta || p.afterRemoveLiquidityReturnDelta);
    }

    function test_RevertWhen_CallerIsNotPoolManager() public {
        vm.expectRevert(ISeansHook.NotPoolManager.selector);
        hook.beforeInitialize(address(this), key, 0);
        vm.expectRevert(ISeansHook.NotPoolManager.selector);
        hook.beforeSwap(address(this), key, swapParams, "");
        vm.expectRevert(ISeansHook.NotPoolManager.selector);
        hook.afterSwap(address(this), key, swapParams, BalanceDelta.wrap(0), "");
    }

    function test_RevertWhen_initializeWithWrongKey() public {
        PoolKey memory wrong = key;
        wrong.fee = 3000; // a static fee would silently ignore the per-swap fee
        vm.prank(address(manager));
        vm.expectRevert(ISeansHook.PoolNotAllowed.selector);
        hook.beforeInitialize(address(this), wrong, 0);

        wrong = key;
        wrong.tickSpacing = 60;
        vm.prank(address(manager));
        vm.expectRevert(ISeansHook.PoolNotAllowed.selector);
        hook.beforeInitialize(address(this), wrong, 0);

        wrong = key;
        wrong.currency1 = Currency.wrap(address(0xdead));
        vm.prank(address(manager));
        vm.expectRevert(ISeansHook.PoolNotAllowed.selector);
        hook.beforeInitialize(address(this), wrong, 0);

        vm.prank(address(manager));
        assertEq(hook.beforeInitialize(address(this), key, 0), IHooks.beforeInitialize.selector);
    }

    function test_RevertWhen_initializeByAnyoneButTheInitializer() public {
        assertEq(hook.INITIALIZER(), address(this));
        vm.prank(address(manager));
        vm.expectRevert(ISeansHook.InitializerOnly.selector);
        hook.beforeInitialize(address(0xBAD), key, 0); // someone else trying to open the pool first
    }

    function test_RevertWhen_constructedWithAKeyThePoolManagerWouldRefuse() public {
        address target = address(uint160(0xF00D << 100) | HOOK_FLAGS);
        vm.expectRevert();
        this.deployTo("SeansHook.sol:SeansHook", _args(token1, token0, 1), target); // currencies out of order
        vm.expectRevert();
        this.deployTo("SeansHook.sol:SeansHook", _args(token0, token1, 0), target); // tick spacing zero
    }

    function test_RevertWhen_callbackWithoutPermissionIsCalled() public {
        ModifyLiquidityParams memory params;
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.beforeRemoveLiquidity(address(this), key, params, "");
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.afterRemoveLiquidity(address(this), key, params, BalanceDelta.wrap(0), BalanceDelta.wrap(0), "");
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.beforeAddLiquidity(address(this), key, params, "");
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.afterAddLiquidity(address(this), key, params, BalanceDelta.wrap(0), BalanceDelta.wrap(0), "");
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.afterInitialize(address(this), key, 0, 0);
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.beforeDonate(address(this), key, 0, 0, "");
        vm.expectRevert(ISeansHook.HookNotImplemented.selector);
        hook.afterDonate(address(this), key, 0, 0, "");
    }

    // ------------------------------------------------------------------ decimals and rounding

    function test_RevertWhen_feedDecimalsUnexpected() public {
        feed.setDecimals(18);
        vm.expectRevert();
        this.deployTo(
            "SeansHook.sol:SeansHook", _args(token0, token1, 1), address(uint160(0xF00D << 100) | HOOK_FLAGS)
        );
    }

    function test_RevertWhen_tokenDecimalsDiffer() public {
        address eighteen = address(new TokenWithDecimals(18));
        (address t0, address t1) = token0 < eighteen ? (token0, eighteen) : (eighteen, token0);
        vm.expectRevert();
        this.deployTo("SeansHook.sol:SeansHook", _args(t0, t1, 1), address(uint160(0xF00D << 100) | HOOK_FLAGS));
    }

    /// @dev External wrapper so `vm.expectRevert` sees the failed deployment as one call.
    function deployTo(string memory what, bytes memory args, address where) external {
        deployCodeTo(what, args, where);
    }

    function test_bandEdgesAre75TicksFromReference() public {
        (uint160 lo, uint160 hi,) = _protectedBand();
        uint160 ref = _refSqrt(ANSWER);
        assertLt(lo, ref);
        assertGt(hi, ref);
        assertApproxEqAbs(TickMath.getTickAtSqrtPrice(hi) - TickMath.getTickAtSqrtPrice(ref), 75, 1);
        assertApproxEqAbs(TickMath.getTickAtSqrtPrice(ref) - TickMath.getTickAtSqrtPrice(lo), 75, 1);
    }

    function testFuzz_referenceConversion(uint256 answer) public {
        answer = bound(answer, 0.25e8, 4e8);
        feed.setRound(PHASE + 10, int256(answer), CLOSE - 8 hours);
        (uint160 lo, uint160 hi,) = _protectedBand();
        uint160 ref = _refSqrt(int256(answer));

        assertLt(lo, ref);
        assertGt(hi, ref);
        // The edges are the reference scaled by sqrt(1.0001^-75) and sqrt(1.0001^75), rounded inward.
        uint256 kLo = TickMath.getSqrtPriceAtTick(-75);
        uint256 kHi = TickMath.getSqrtPriceAtTick(75);
        assertGe(uint256(lo) * Q96, uint256(ref) * kLo);
        assertLe(uint256(hi) * Q96, (uint256(ref) + 1) * kHi);
        assertApproxEqRel(uint256(hi) * Q96 / lo, kHi * Q96 / kLo, 1e9); // one part in a billion
    }

    // ------------------------------------------------------------------ calendar

    function test_status_openBeforeTheClose() public view {
        (bool isProtected, uint48 closeTs, uint48 openTs) = hook.status();
        assertFalse(isProtected);
        assertEq(closeTs, CLOSE - WEEK);
        assertEq(openTs, CLOSE - WEEK + 172_800);
    }

    function test_status_protectedFromTheCloseSecond() public {
        vm.warp(CLOSE);
        (bool isProtected, uint48 closeTs, uint48 openTs) = hook.status();
        assertTrue(isProtected);
        assertEq(closeTs, CLOSE);
        assertEq(openTs, OPEN);

        vm.warp(OPEN - 1);
        (isProtected,,) = hook.status();
        assertTrue(isProtected);
    }

    function testFuzz_calendarBoundaries(uint256 weeksAhead, uint256 offset) public {
        weeksAhead = bound(weeksAhead, 0, 520);
        offset = bound(offset, 0, WEEK - 1);
        uint256 ts = CLOSE + weeksAhead * WEEK + offset;
        // A round published this very second: fresh if the scheduled open has passed.
        feed.setRound(PHASE + 11, ANSWER, ts);
        vm.warp(ts);

        (bool isProtected, uint48 closeTs, uint48 openTs) = hook.status();
        assertEq(closeTs, CLOSE + weeksAhead * WEEK);
        assertEq(openTs, closeTs + 172_800);
        assertEq(isProtected, offset < 172_800);
    }

    // ------------------------------------------------------------------ oracle: freeze

    function test_freeze_acceptsLatestPreCloseRound() public {
        vm.warp(CLOSE + 1 hours);
        vm.expectEmit(true, true, false, false, address(hook));
        emit ISeansHook.ReferenceFrozen(uint48(CLOSE), PHASE + 10, 0, 0, 0, 0);
        hook.freeze(PHASE + 10);

        (uint48 closeTs, uint80 roundId, uint160 lo, uint160 hi) = hook.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(roundId, PHASE + 10);
        assertLt(lo, hi);
    }

    function test_freeze_acceptsRoundWithSuccessorAfterClose() public {
        feed.setRound(PHASE + 11, ANSWER + 40_000, CLOSE + 2 hours); // a heartbeat inside the closure
        vm.warp(CLOSE + 3 hours);
        hook.freeze(PHASE + 10);
        (, uint80 roundId,,) = hook.frozen();
        assertEq(roundId, PHASE + 10);
    }

    function test_freeze_canBeCalledByAnyone() public {
        vm.warp(CLOSE + 1 hours);
        vm.prank(address(0xA11CE));
        hook.freeze(PHASE + 10);
        (uint48 closeTs,,,) = hook.frozen();
        assertEq(closeTs, CLOSE);
    }

    function test_freezeTwice_keepsTheFirstReference() public {
        (uint160 lo, uint160 hi,) = _protectedBand();
        feed.setRound(PHASE + 11, ANSWER * 2, CLOSE + 2 hours);
        hook.freeze(PHASE + 11); // ignored: this closure already has its reference
        hook.freeze(PHASE + 10);
        (, uint80 roundId, uint160 lo2, uint160 hi2) = hook.frozen();
        assertEq(roundId, PHASE + 10);
        assertEq(lo2, lo);
        assertEq(hi2, hi);
    }

    function test_RevertWhen_freezeWhileOpen() public {
        vm.expectRevert(ISeansHook.SessionOpen.selector);
        hook.freeze(PHASE + 10);
    }

    function test_RevertWhen_freezeRoundInsideClosure() public {
        feed.setRound(PHASE + 11, ANSWER, CLOSE + 2 hours);
        vm.warp(CLOSE + 3 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 11));
        hook.freeze(PHASE + 11);
    }

    function test_RevertWhen_freezeRoundAtExactCloseSecond() public {
        feed.setRound(PHASE + 11, ANSWER, CLOSE);
        vm.warp(CLOSE + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 11));
        hook.freeze(PHASE + 11);
    }

    function test_RevertWhen_freezeRoundHasPreCloseSuccessor() public {
        feed.setRound(PHASE + 9, ANSWER, CLOSE - 1 days);
        vm.warp(CLOSE + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 9));
        hook.freeze(PHASE + 9);
    }

    function test_RevertWhen_freezeAnswerNotPositive() public {
        feed.setRound(PHASE + 10, 0, CLOSE - 8 hours);
        vm.warp(CLOSE + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 10));
        hook.freeze(PHASE + 10);
    }

    function test_RevertWhen_freezeAnswerLeavesNoUsableBand() public {
        feed.setRound(PHASE + 10, type(int256).max, CLOSE - 8 hours);
        vm.warp(CLOSE + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 10));
        hook.freeze(PHASE + 10);
    }

    function test_RevertWhen_feedDecimalsChangedBeforeTheFreeze() public {
        feed.setDecimals(18); // for example after a proxy upgrade
        vm.warp(CLOSE + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 10));
        hook.freeze(PHASE + 10);
    }

    function test_RevertWhen_nextRoundIsEmpty() public {
        // Round 11 is missing: an empty next round is no proof that round 10 was the last before the close.
        feed.setRound(PHASE + 12, ANSWER, CLOSE + 2 hours);
        vm.warp(CLOSE + 3 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 10));
        hook.freeze(PHASE + 10);
    }

    function test_RevertWhen_roundIsAheadOfTheFeed() public {
        vm.warp(CLOSE + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 50));
        hook.freeze(PHASE + 50);
    }

    function test_RevertWhen_roundIsFromAnotherPhase() public {
        feed.setRound((uint80(2) << 64) + 1, ANSWER, CLOSE + 2 hours); // the feed moved to a new phase
        vm.warp(CLOSE + 3 hours);
        vm.expectRevert();
        hook.freeze(PHASE + 10);
    }

    // ------------------------------------------------------------------ oracle: finding the round

    function test_findRound_returnsLatestWhenItPredatesTheClose() public {
        vm.warp(CLOSE + 1 hours);
        assertEq(hook.findRound(), PHASE + 10);
    }

    function test_findRound_walksBackPastRoundsInsideTheClosure() public {
        feed.setRound(PHASE + 11, ANSWER, CLOSE + 1 hours);
        feed.setRound(PHASE + 12, ANSWER, CLOSE + 25 hours);
        vm.warp(CLOSE + 26 hours);
        assertEq(hook.findRound(), PHASE + 10);
    }

    function test_RevertWhen_findRoundMeetsAGap() public {
        feed.setRound(PHASE + 12, ANSWER, CLOSE + 2 hours);
        vm.warp(CLOSE + 3 hours);
        vm.expectRevert(ISeansHook.ReferenceUnavailable.selector);
        hook.findRound();
    }

    function test_RevertWhen_findRoundReachesAPhaseBoundary() public {
        // The feed moved to a new phase during the closure: its first round has no predecessor to prove.
        feed.setRound((uint80(2) << 64) + 1, ANSWER, CLOSE + 2 hours);
        vm.warp(CLOSE + 3 hours);
        vm.expectRevert(ISeansHook.ReferenceUnavailable.selector);
        hook.findRound();
    }

    function test_RevertWhen_findRoundWalksTooFar() public {
        for (uint80 i = 11; i <= 19; ++i) {
            feed.setRound(PHASE + i, ANSWER, CLOSE + uint256(i) * 1 hours);
        }
        vm.warp(CLOSE + 20 hours);
        vm.expectRevert(ISeansHook.ReferenceUnavailable.selector);
        hook.findRound();
    }

    function test_lazyFreezeOnFirstProtectedSwap() public {
        feed.setRound(PHASE + 11, ANSWER + 40_000, CLOSE + 2 hours);
        vm.warp(CLOSE + 3 hours);
        uint160 ref = _refSqrt(ANSWER);
        uint24 fee = _swap(ref, ref);

        (uint48 closeTs, uint80 roundId,,) = hook.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(roundId, PHASE + 10);
        assertEq(fee, hook.FEE_PROTECTED() | LPFeeLibrary.OVERRIDE_FEE_FLAG);
    }

    function test_RevertWhen_noReference_swapsFailClosed() public {
        feed.setRound(PHASE + 12, ANSWER, CLOSE + 2 hours); // a gap hides the last pre-close round
        vm.warp(CLOSE + 3 hours);
        manager.setPrice(_refSqrt(ANSWER));
        vm.prank(address(manager));
        vm.expectRevert(ISeansHook.ReferenceUnavailable.selector);
        hook.beforeSwap(address(this), key, swapParams, "");
    }

    // ------------------------------------------------------------------ oracle: reopening

    function test_protectionHeldAfterOpenUntilFreshRound() public {
        (, uint160 hi, uint160 mid) = _protectedBand();

        vm.warp(OPEN + 3 hours); // the market is open, the feed has not published yet
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);
        _expectOutsideBand(mid, hi + 1);

        feed.setRound(PHASE + 11, ANSWER - 270_000, OPEN + 3 hours + 21 minutes);
        vm.warp(OPEN + 3 hours + 22 minutes);
        (isProtected,,) = hook.status();
        assertFalse(isProtected);
        uint24 fee = _swap(mid, hi * 2); // no band once the oracle confirmed a post-open price
        assertEq(fee, hook.FEE_OPEN() | LPFeeLibrary.OVERRIDE_FEE_FLAG);
    }

    function test_roundPublishedBeforeTheOpenDoesNotRelease() public {
        _protectedBand();
        feed.setRound(PHASE + 11, ANSWER, OPEN - 1); // a weekend heartbeat
        vm.warp(OPEN + 1 hours);
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);
    }

    function test_roundAtExactOpenSecondReleases() public {
        _protectedBand();
        feed.setRound(PHASE + 11, ANSWER, OPEN);
        vm.warp(OPEN);
        (bool isProtected,,) = hook.status();
        assertFalse(isProtected);
    }

    function test_deadFeedStaysProtectedAndKeepsTheBand() public {
        (, uint160 hi, uint160 mid) = _protectedBand();
        feed.setReverts(true);
        vm.warp(OPEN + 3 days); // midweek: still the same closure, and the feed is down
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);

        assertEq(_swap(mid, mid + 1), hook.FEE_PROTECTED() | LPFeeLibrary.OVERRIDE_FEE_FLAG);
        _expectOutsideBand(mid, hi + 1);
    }

    function test_feedReturningNothingStaysProtectedAndKeepsTheBand() public {
        (, uint160 hi, uint160 mid) = _protectedBand();
        feed.setMode(MockFeed.Mode.ReturnsNothing);
        vm.warp(OPEN + 1 hours);
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);
        assertEq(_swap(mid, mid + 1), hook.FEE_PROTECTED() | LPFeeLibrary.OVERRIDE_FEE_FLAG);
        _expectOutsideBand(mid, hi + 1);
    }

    function test_feedBurningItsGasStaysProtectedAndKeepsTheBand() public {
        (, uint160 hi, uint160 mid) = _protectedBand();
        feed.setMode(MockFeed.Mode.BurnsGas);
        vm.warp(OPEN + 1 hours);
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);
        assertEq(_swap(mid, mid + 1), hook.FEE_PROTECTED() | LPFeeLibrary.OVERRIDE_FEE_FLAG);
        _expectOutsideBand(mid, hi + 1);
    }

    function test_nonPositiveLatestAnswerDoesNotRelease() public {
        _protectedBand();
        feed.setRound(PHASE + 11, 0, OPEN + 1 hours);
        vm.warp(OPEN + 2 hours);
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected);
    }

    function test_referenceFromPreviousWeekNotReused() public {
        (uint160 lo, uint160 hi,) = _protectedBand();

        feed.setRound(PHASE + 11, 1.2e8, CLOSE + WEEK - 5 hours); // next Friday's last round
        vm.warp(CLOSE + WEEK + 1 hours);
        uint160 ref = _refSqrt(1.2e8);
        _swap(ref, ref);

        (uint48 closeTs, uint80 roundId, uint160 lo2, uint160 hi2) = hook.frozen();
        assertEq(closeTs, CLOSE + WEEK);
        assertEq(roundId, PHASE + 11);
        assertTrue(lo2 != lo && hi2 != hi);
    }

    // ------------------------------------------------------------------ front-running and MEV: the band rule

    function test_inBandSwapPasses_feeIs3000() public {
        (uint160 lo, uint160 hi, uint160 mid) = _protectedBand();
        assertEq(_swap(mid, lo), 3000 | LPFeeLibrary.OVERRIDE_FEE_FLAG); // edges are inside
        _swap(lo, hi);
        _swap(hi, mid);
    }

    function test_RevertWhen_swapEndsOutsideBand() public {
        (uint160 lo, uint160 hi, uint160 mid) = _protectedBand();
        _expectOutsideBand(mid, hi + 1);
        _expectOutsideBand(mid, lo - 1);
    }

    function test_correctiveSwapOutsideBandPasses() public {
        (uint160 lo, uint160 hi, uint160 mid) = _protectedBand();
        _swap(hi + 1000, hi + 400); // still outside, strictly closer
        _swap(lo - 1000, lo - 400);
        _swap(hi + 1000, mid); // back into the band
        _swap(lo - 1000, lo);
    }

    function test_RevertWhen_outsideAndNotStrictlyCloser() public {
        (uint160 lo, uint160 hi,) = _protectedBand();
        _expectOutsideBand(hi + 400, hi + 1000);
        _expectOutsideBand(hi + 400, hi + 400); // no movement is not an improvement
        _expectOutsideBand(lo - 400, lo - 1000);
        _expectOutsideBand(lo - 400, lo - 400);
    }

    function test_RevertWhen_swapOvershootsThroughBand() public {
        (uint160 lo, uint160 hi,) = _protectedBand();
        _expectOutsideBand(hi + 1000, lo - 1);
        _expectOutsideBand(lo - 1000, hi + 1);
    }

    function test_pushOutThenPullBack_firstLegReverts() public {
        (, uint160 hi, uint160 mid) = _protectedBand();
        _expectOutsideBand(mid, hi + 500); // every swap is checked on its own start and end
    }

    function testFuzz_protectedSwapNeverWorsensOutsideDeviation(uint160 startPrice, uint160 endPrice) public {
        (uint160 lo, uint160 hi,) = _protectedBand();
        startPrice = uint160(bound(startPrice, lo / 2, uint256(hi) * 2));
        endPrice = uint160(bound(endPrice, lo / 2, uint256(hi) * 2));

        try manager.swap(hook, key, swapParams, startPrice, endPrice) {
            bool inside = endPrice >= lo && endPrice <= hi;
            bool closerAbove = startPrice > hi && endPrice > hi && endPrice < startPrice;
            bool closerBelow = startPrice < lo && endPrice < lo && endPrice > startPrice;
            assertTrue(inside || closerAbove || closerBelow);
        } catch (bytes memory reason) {
            assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);
            assertFalse(endPrice >= lo && endPrice <= hi);
        }
    }

    function test_openSessionSwap_feeIs500_noBand() public {
        uint160 ref = _refSqrt(ANSWER);
        uint24 fee = _swap(ref, ref * 2);
        assertEq(fee, 500 | LPFeeLibrary.OVERRIDE_FEE_FLAG);
        (uint48 closeTs,,,) = hook.frozen();
        assertEq(closeTs, 0); // nothing is frozen while open
    }
}
