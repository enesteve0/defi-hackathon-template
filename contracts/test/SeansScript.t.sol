// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";

import {SeansHook} from "../src/SeansHook.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";
import {SeansScript, IERC20Like} from "../script/Seans.s.sol";

/// @notice Rehearses the deployment script's stages on a Fuji fork with a small faucet-sized balance, so the
/// live run holds no surprises. The hook itself is deployed by the test: the script's CREATE2 route only
/// applies when broadcasting.
contract SeansScriptForkTest is Test {
    using StateLibrary for IPoolManager;

    uint256 internal constant FORK_BLOCK = 62_099_874;
    uint256 internal constant CLOSE = 1_796_421_600;
    IPoolManager internal constant MANAGER = IPoolManager(0x908fEB9E2B24b6ef4DE9FA377740214f770B4472);
    IPositionManager internal constant POSM = IPositionManager(0x08Ee70759839fDCf0eC783768572fcF8728229F3);
    IAggregatorV3 internal constant FEED = IAggregatorV3(0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0);
    address internal constant USDC = 0x5425890298aed601595a70AB815c96711a31Bc65;
    address internal constant EURC = 0x5E44db7996c682E92a960b65AC713a54AD815c6B;

    function testFork_scriptStages_openPoolAboveBand_thenDemo() public {
        vm.createSelectFork("fuji", FORK_BLOCK);

        uint256 key = uint256(keccak256("seans script rehearsal"));
        address me = vm.addr(key);
        vm.setEnv("PRIVATE_KEY", vm.toString(bytes32(key)));
        vm.deal(me, 1 ether);
        deal(USDC, me, 20e6);
        deal(EURC, me, 20e6);

        bytes memory args = abi.encode(MANAGER, FEED, Currency.wrap(USDC), Currency.wrap(EURC), int24(1), me);
        (, bytes32 salt) = HookMiner.find(address(this), 0x20C0, type(SeansHook).creationCode, args);
        SeansHook hook = new SeansHook{salt: salt}(MANAGER, FEED, Currency.wrap(USDC), Currency.wrap(EURC), 1, me);
        vm.setEnv("SEANS_HOOK", vm.toString(address(hook)));

        SeansScript script = new SeansScript();
        script.approvals();

        vm.warp(CLOSE + 2 hours); // deployed in the middle of the closure, as the live run will be
        uint256 tokenId = POSM.nextTokenId();
        script.openPool(110);
        vm.setEnv("SEANS_TOKEN_ID", vm.toString(tokenId));

        (uint48 closeTs,, uint160 lo, uint160 hi) = hook.frozen();
        assertEq(closeTs, CLOSE);
        PoolId id = hook.POOL_ID();
        (uint160 startPrice,,,) = MANAGER.getSlot0(id);
        assertGt(startPrice, hi, "the pool starts above the band");
        uint128 liquidityBefore = POSM.getPositionLiquidity(tokenId);

        script.demo();

        (uint160 endPrice,,,) = MANAGER.getSlot0(id);
        assertTrue(endPrice >= lo && endPrice <= hi, "the demo ends inside the band");
        assertEq(POSM.getPositionLiquidity(tokenId), liquidityBefore - liquidityBefore / 10);
        assertGt(IERC20Like(USDC).balanceOf(me), 1e6);
        assertGt(IERC20Like(EURC).balanceOf(me), 1e6);
    }
}
