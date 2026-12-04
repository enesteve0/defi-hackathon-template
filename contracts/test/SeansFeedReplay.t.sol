// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";

import {SeansHook} from "../src/SeansHook.sol";
import {ISeansHook} from "../src/interfaces/ISeansHook.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";
import {FakeManager} from "./utils/Mocks.sol";

/// @notice Replays one real weekend of the Chainlink EUR/USD feed on Fuji, block by block, to show how the
/// hook's session logic reads it: the closure of Friday 2026-11-27 22:00 UTC, the heartbeat rounds published
/// inside it, and the first round after the scheduled reopen, which arrived 3 h 21 min 39 s late.
/// @dev These blocks predate the organizers' DEX, so only the feed and the tokens are read; the PoolManager is
/// a stand-in. Swaps are covered by SeansFork.t.sol.
contract SeansFeedReplayTest is Test {
    IAggregatorV3 internal constant FEED = IAggregatorV3(0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0);
    address internal constant USDC = 0x5425890298aed601595a70AB815c96711a31Bc65;
    address internal constant EURC = 0x5E44db7996c682E92a960b65AC713a54AD815c6B;

    uint256 internal constant CLOSE = 1_795_816_800; // Friday 2026-11-27 22:00:00 UTC
    uint256 internal constant OPEN = CLOSE + 172_800; // Sunday 2026-11-29 22:00:00 UTC
    uint80 internal constant PHASE = uint80(1) << 64;

    uint256 internal constant BLOCK_BEFORE_CLOSE = 61_734_121;
    uint256 internal constant BLOCK_INSIDE_CLOSURE = 61_771_240;
    uint256 internal constant BLOCK_AT_SCHEDULED_OPEN = 61_828_050;
    uint256 internal constant BLOCK_BEFORE_FRESH_ROUND = 61_835_051;
    uint256 internal constant BLOCK_WITH_FRESH_ROUND = 61_835_055;

    function _hookAt(uint256 blockNumber) internal returns (SeansHook hook) {
        vm.createSelectFork("fuji", blockNumber);
        FakeManager manager = new FakeManager();
        address target = address(uint160(0xBEEF << 100) | 0x20C0);
        bytes memory args = abi.encode(
            IPoolManager(address(manager)), FEED, Currency.wrap(USDC), Currency.wrap(EURC), int24(1), address(this)
        );
        deployCodeTo("SeansHook.sol:SeansHook", args, target);
        hook = SeansHook(target);
    }

    function testFork_replay_lastRoundBeforeTheCloseIsTheLatestOne() public {
        SeansHook hook = _hookAt(BLOCK_BEFORE_CLOSE);
        assertLt(block.timestamp, CLOSE);
        (bool isProtected,,) = hook.status();
        assertFalse(isProtected, "open on Friday afternoon");

        vm.warp(CLOSE); // the close itself: round 953 is still the feed's latest
        (isProtected,,) = hook.status();
        assertTrue(isProtected);
        assertEq(hook.findRound(), PHASE + 953);
        hook.freeze(PHASE + 953);
        (uint48 closeTs, uint80 roundId,,) = hook.frozen();
        assertEq(closeTs, CLOSE);
        assertEq(roundId, PHASE + 953);
    }

    function testFork_replay_heartbeatInsideTheClosureIsNotTheReference() public {
        SeansHook hook = _hookAt(BLOCK_INSIDE_CLOSURE);
        (uint80 latestId,,, uint256 updatedAt,) = FEED.latestRoundData();
        assertEq(latestId, PHASE + 954);
        assertGe(updatedAt, CLOSE);

        assertEq(hook.findRound(), PHASE + 953, "walks back past the heartbeat");
        vm.expectRevert(abi.encodeWithSelector(ISeansHook.RoundNotEligible.selector, PHASE + 954));
        hook.freeze(PHASE + 954);
        hook.freeze(PHASE + 953);
        (, uint80 roundId,,) = hook.frozen();
        assertEq(roundId, PHASE + 953);
    }

    function testFork_replay_scheduledOpenWithoutFreshRoundStaysProtected() public {
        SeansHook hook = _hookAt(BLOCK_AT_SCHEDULED_OPEN);
        if (block.timestamp < OPEN) vm.warp(OPEN);
        (bool isProtected, uint48 closeTs, uint48 openTs) = hook.status();
        assertEq(closeTs, CLOSE);
        assertEq(openTs, OPEN);
        assertTrue(isProtected, "the feed's latest round predates the open");
    }

    function testFork_replay_protectionHeldForThreeHoursUntilTheFreshRound() public {
        SeansHook hook = _hookAt(BLOCK_BEFORE_FRESH_ROUND);
        assertGt(block.timestamp, OPEN + 3 hours);
        (bool isProtected,,) = hook.status();
        assertTrue(isProtected, "still waiting for a post-open round");

        hook = _hookAt(BLOCK_WITH_FRESH_ROUND);
        (uint80 latestId,,, uint256 updatedAt,) = FEED.latestRoundData();
        assertEq(latestId, PHASE + 956);
        assertEq(updatedAt - OPEN, 3 hours + 21 minutes + 39 seconds);
        (isProtected,,) = hook.status();
        assertFalse(isProtected, "released by the first round published after the open");
    }
}
