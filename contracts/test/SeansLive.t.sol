// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, Vm} from "forge-std/Test.sol";
import {IERC721} from "forge-std/interfaces/IERC721.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {CustomRevert} from "@uniswap/v4-core/src/libraries/CustomRevert.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {Actions} from "v4-periphery/src/libraries/Actions.sol";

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

/// @notice The Seans hook that is deployed on Avalanche Fuji, tested where it stands: its pool, the reference it
/// stored and the position that funds the pool are the ones the recorded demo transactions left on chain.
/// @dev No hook is deployed, no pool is initialized and no reference is frozen here, and the clock is never
/// moved. The fork block is on Friday 2026-12-04 at 22:01:36 UTC, 96 seconds into the weekend closure, so the
/// hook is already protected.
contract SeansLiveTest is Test {
    using StateLibrary for IPoolManager;
    using PoolIdLibrary for PoolKey;

    /// @dev The demo ended with a liquidity withdrawal in block 62,109,882 (transaction
    /// 0x05c9423cf33b21c865bc006bd6f240cb46a15b7744f36baf2b55721b5540f9df). This block is 20 blocks later and
    /// the PoolManager logged nothing for the pool in between, so the fork starts from the state the demo left.
    uint256 internal constant FORK_BLOCK = 62_109_902;
    uint256 internal constant CLOSE = 1_796_421_600; // Friday 2026-12-04 22:00:00 UTC
    uint80 internal constant PHASE = uint80(1) << 64;
    uint160 internal constant HOOK_FLAGS = 0x20C0;
    bytes32 internal constant SWAP_TOPIC =
        keccak256("Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)");

    SeansHook internal constant HOOK = SeansHook(0x45c0c096526f048271Ff571623e98f1188cf60C0);
    PoolId internal constant POOL_ID = PoolId.wrap(0x86a7547f891b00e52d9845591b36e5165254c6f1ec2b9b59fb4fc662c529eb7d);
    IPoolManager internal constant MANAGER = IPoolManager(0x908fEB9E2B24b6ef4DE9FA377740214f770B4472);
    IOrganizerRouter internal constant ROUTER = IOrganizerRouter(0x58C4Ac39F853dEC20fCfb95CFb6A837801783D84);
    IPositionManager internal constant POSM = IPositionManager(0x08Ee70759839fDCf0eC783768572fcF8728229F3);
    IAggregatorV3 internal constant FEED = IAggregatorV3(0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0);
    address internal constant USDC = 0x5425890298aed601595a70AB815c96711a31Bc65;
    address internal constant EURC = 0x5E44db7996c682E92a960b65AC713a54AD815c6B;

    // The band the demo froze, and the position that holds the pool's liquidity.
    uint160 internal constant BAND_LO = 75825023718180055490445217667;
    uint160 internal constant BAND_HI = 76395820669788566700814405372;
    uint256 internal constant POSITION_ID = 12;
    address internal constant POSITION_OWNER = 0x316A9e747687de0f3b50CE7f7eaEAcA941916114;

    PoolKey internal key;

    function setUp() public {
        vm.createSelectFork("fuji", FORK_BLOCK);

        key = PoolKey({
            currency0: Currency.wrap(USDC),
            currency1: Currency.wrap(EURC),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 1,
            hooks: IHooks(address(HOOK))
        });

        // This contract is the trader. Its USDC exists only on the fork.
        deal(USDC, address(this), 100e6);
        IERC20Like(USDC).approve(address(ROUTER), type(uint256).max);
    }

    // ------------------------------------------------------------------ helpers

    function _slot0() internal view returns (uint160 price, int24 tick) {
        (price, tick,,) = MANAGER.getSlot0(POOL_ID);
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

    function _unwrapHookError(bytes memory err, bytes4 callback) internal pure returns (bytes memory reason) {
        assertEq(bytes4(err), CustomRevert.WrappedError.selector, "not a wrapped hook error");
        address target;
        bytes4 selector;
        bytes memory details;
        (target, selector, reason, details) = abi.decode(_stripSelector(err), (address, bytes4, bytes, bytes));
        assertEq(target, address(HOOK));
        assertEq(selector, callback);
        assertEq(bytes4(details), Hooks.HookCallFailed.selector);
    }

    function _stripSelector(bytes memory data) internal pure returns (bytes memory out) {
        out = new bytes(data.length - 4);
        for (uint256 i; i < out.length; ++i) {
            out[i] = data[i + 4];
        }
    }

    /// @dev The fee in the PoolManager's last `Swap` event for the live pool.
    function _lastSwapFee(Vm.Log[] memory logs) internal pure returns (uint24 fee) {
        bool found;
        for (uint256 i; i < logs.length; ++i) {
            if (
                logs[i].emitter == address(MANAGER) && logs[i].topics[0] == SWAP_TOPIC
                    && logs[i].topics[1] == PoolId.unwrap(POOL_ID)
            ) {
                (,,,,, fee) = abi.decode(logs[i].data, (int128, int128, uint160, uint128, int24, uint24));
                found = true;
            }
        }
        require(found, "no Swap event");
    }

    /// @dev Removes `liquidity` from the live position through the organizers' PositionManager, as its owner.
    function _decreaseAsOwner(uint256 liquidity) internal {
        bytes memory actions = abi.encodePacked(uint8(Actions.DECREASE_LIQUIDITY), uint8(Actions.TAKE_PAIR));
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(POSITION_ID, liquidity, uint128(0), uint128(0), bytes(""));
        params[1] = abi.encode(key.currency0, key.currency1, POSITION_OWNER);
        bytes memory unlockData = abi.encode(actions, params);
        uint256 deadline = block.timestamp + 60;

        vm.prank(POSITION_OWNER);
        POSM.modifyLiquidities(unlockData, deadline);
    }

    // ------------------------------------------------------------------ what the demo left on chain

    function testFork_live_storedReferenceIsRound965() public view {
        // The address carries exactly the bits for beforeInitialize, beforeSwap and afterSwap.
        assertEq(uint160(address(HOOK)) & Hooks.ALL_HOOK_MASK, HOOK_FLAGS);
        // The key the swaps below use is the one pool this hook accepts.
        assertEq(PoolId.unwrap(HOOK.POOL_ID()), PoolId.unwrap(POOL_ID));
        assertEq(PoolId.unwrap(key.toId()), PoolId.unwrap(POOL_ID));

        // Protected by the chain's own clock.
        (bool isProtected, uint48 currentClose,) = HOOK.status();
        assertTrue(isProtected);
        assertEq(currentClose, CLOSE);

        (uint48 closeTs, uint80 roundId, uint160 lo, uint160 hi) = HOOK.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(roundId, PHASE + 965);
        assertEq(lo, BAND_LO);
        assertEq(hi, BAND_HI);

        // Round 965 answered 1.08362 USD per EUR and was published before the close.
        (, int256 answer,, uint256 updatedAt,) = FEED.getRoundData(roundId);
        assertEq(answer, 108_362_000);
        assertLt(updatedAt, closeTs);

        // The demo's corrective swaps left the pool inside the band.
        (uint160 price, int24 tick) = _slot0();
        assertGe(price, lo);
        assertLe(price, hi);
        assertEq(tick, -757);
    }

    // ------------------------------------------------------------------ swaps through the organizer router

    function testFork_live_RevertWhen_twoUsdcSaleWouldLeaveTheBand() public {
        (,, uint160 lo, uint160 hi) = HOOK.frozen();
        (uint160 priceBefore,) = _slot0();
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(address(this));

        bytes memory reason = _swapExpectingHookError(true, 2e6, IHooks.afterSwap.selector);
        assertEq(bytes4(reason), ISeansHook.OutsideBand.selector);

        // The hook reports where the sale started, where it would have ended, and the stored band.
        (uint160 startPrice, uint160 endPrice, uint160 reportedLo, uint160 reportedHi) =
            abi.decode(_stripSelector(reason), (uint160, uint160, uint160, uint160));
        assertEq(startPrice, priceBefore);
        assertLt(endPrice, lo);
        assertEq(reportedLo, lo);
        assertEq(reportedHi, hi);

        // The refused sale moved nothing.
        (uint160 priceAfter,) = _slot0();
        assertEq(priceAfter, priceBefore);
        assertEq(IERC20Like(USDC).balanceOf(address(this)), usdcBefore);
    }

    function testFork_live_halfUsdcSalePasses_feeIs3000() public {
        (,, uint160 lo, uint160 hi) = HOOK.frozen();
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(address(this));
        uint256 eurcBefore = IERC20Like(EURC).balanceOf(address(this));

        vm.recordLogs();
        uint256 amountOut = _swap(true, 0.5e6);
        assertEq(_lastSwapFee(vm.getRecordedLogs()), 3000);

        // 0.5 USDC buys 0.460971 EURC at the closed-session fee.
        assertEq(amountOut, 460_971);
        assertEq(usdcBefore - IERC20Like(USDC).balanceOf(address(this)), 0.5e6);
        assertEq(IERC20Like(EURC).balanceOf(address(this)) - eurcBefore, amountOut);

        // The sale moved the pool from tick -757 to tick -810, still inside the band.
        (uint160 price, int24 tick) = _slot0();
        assertGe(price, lo);
        assertLe(price, hi);
        assertEq(tick, -810);
    }

    // ------------------------------------------------------------------ liquidity through the PositionManager

    function testFork_live_ownerCanRemoveLiquidityWhileProtected() public {
        assertEq(IERC721(address(POSM)).ownerOf(POSITION_ID), POSITION_OWNER);
        (bool isProtected,,) = HOOK.status();
        assertTrue(isProtected);

        uint256 liquidity = POSM.getPositionLiquidity(POSITION_ID);
        uint256 removed = liquidity / 10;
        assertGt(removed, 0);
        uint256 usdcBefore = IERC20Like(USDC).balanceOf(POSITION_OWNER);
        uint256 eurcBefore = IERC20Like(EURC).balanceOf(POSITION_OWNER);

        _decreaseAsOwner(removed);

        assertEq(POSM.getPositionLiquidity(POSITION_ID), liquidity - removed);
        // The position spans the current price, so both tokens come back.
        assertGt(IERC20Like(USDC).balanceOf(POSITION_OWNER), usdcBefore);
        assertGt(IERC20Like(EURC).balanceOf(POSITION_OWNER), eurcBefore);
    }
}
