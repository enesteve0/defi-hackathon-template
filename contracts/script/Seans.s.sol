// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {SqrtPriceMath} from "@uniswap/v4-core/src/libraries/SqrtPriceMath.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {FixedPointMathLib} from "solmate/src/utils/FixedPointMathLib.sol";
import {IPositionManager} from "v4-periphery/src/interfaces/IPositionManager.sol";
import {Actions} from "v4-periphery/src/libraries/Actions.sol";
import {LiquidityAmounts} from "v4-periphery/src/libraries/LiquidityAmounts.sol";
import {HookMiner} from "v4-periphery/test/shared/HookMiner.sol";
import {IAllowanceTransfer} from "permit2/src/interfaces/IAllowanceTransfer.sol";

import {SeansHook} from "../src/SeansHook.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";

interface IERC20Like {
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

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

/// @notice Deploys Seans on Avalanche Fuji and runs the demo transactions, in four stages:
///   forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "approvals()"
///   forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "deployHook()"
///   SEANS_HOOK=0x... forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "openPool(int24)" 110
///   SEANS_HOOK=0x... SEANS_TOKEN_ID=n forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "demo()"
/// The key comes from PRIVATE_KEY in the environment and must be a Fuji-only test key.
contract SeansScript is Script {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    uint256 internal constant FUJI_CHAIN_ID = 43_113;
    address internal constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    uint160 internal constant HOOK_FLAGS = 0x20C0; // beforeInitialize | beforeSwap | afterSwap

    IPoolManager internal constant MANAGER = IPoolManager(0x908fEB9E2B24b6ef4DE9FA377740214f770B4472);
    IOrganizerRouter internal constant ROUTER = IOrganizerRouter(0x58C4Ac39F853dEC20fCfb95CFb6A837801783D84);
    IPositionManager internal constant POSM = IPositionManager(0x08Ee70759839fDCf0eC783768572fcF8728229F3);
    IAllowanceTransfer internal constant PERMIT2 = IAllowanceTransfer(0x000000000022D473030F116dDEE9F6B43aC78BA3);
    IAggregatorV3 internal constant FEED = IAggregatorV3(0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0);
    address internal constant USDC = 0x5425890298aed601595a70AB815c96711a31Bc65;
    address internal constant EURC = 0x5E44db7996c682E92a960b65AC713a54AD815c6B;

    int24 internal constant TICK_SPACING = 1;
    int24 internal constant RANGE_TICKS = 1500;
    /// @dev LP fee while protected, in hundredths of a bip; used to size swap inputs.
    uint256 internal constant PROTECTED_FEE = 3000;

    modifier onFuji() {
        require(block.chainid == FUJI_CHAIN_ID, "not Avalanche Fuji");
        _;
    }

    function _key(address hook) internal pure returns (PoolKey memory) {
        return PoolKey({
            currency0: Currency.wrap(USDC),
            currency1: Currency.wrap(EURC),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: TICK_SPACING,
            hooks: IHooks(hook)
        });
    }

    /// @notice Stage 1: token approvals for the router (swaps) and, through Permit2, the PositionManager.
    function approvals() external onFuji {
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        IERC20Like(USDC).approve(address(ROUTER), type(uint256).max);
        IERC20Like(EURC).approve(address(ROUTER), type(uint256).max);
        IERC20Like(USDC).approve(address(PERMIT2), type(uint256).max);
        IERC20Like(EURC).approve(address(PERMIT2), type(uint256).max);
        PERMIT2.approve(USDC, address(POSM), type(uint160).max, type(uint48).max);
        PERMIT2.approve(EURC, address(POSM), type(uint160).max, type(uint48).max);
        vm.stopBroadcast();
    }

    /// @notice Stage 2: mines a salt for the permission bits and deploys the hook through the CREATE2 deployer.
    function deployHook() external onFuji returns (address) {
        // The deployer is also the only account that may initialize the pool.
        address me = vm.addr(vm.envUint("PRIVATE_KEY"));
        bytes memory args = abi.encode(MANAGER, FEED, Currency.wrap(USDC), Currency.wrap(EURC), TICK_SPACING, me);
        (address expected, bytes32 salt) =
            HookMiner.find(CREATE2_DEPLOYER, HOOK_FLAGS, type(SeansHook).creationCode, args);

        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        SeansHook hook =
            new SeansHook{salt: salt}(MANAGER, FEED, Currency.wrap(USDC), Currency.wrap(EURC), TICK_SPACING, me);
        vm.stopBroadcast();

        require(address(hook) == expected, "hook address differs from the mined one");
        console2.log("SEANS_HOOK", address(hook));
        console2.logBytes32(salt);
        return address(hook);
    }

    /// @notice Stage 3: initializes the pool `offsetTicks` away from the reference, adds liquidity through the
    /// organizers' PositionManager, and freezes the reference when the session is protected.
    /// @dev A non-zero offset starts the pool outside the band on purpose, so that the corrective path can be
    /// shown with real transactions while the market is closed.
    function openPool(int24 offsetTicks) external onFuji {
        SeansHook hook = SeansHook(vm.envAddress("SEANS_HOOK"));
        PoolKey memory key = _key(address(hook));
        address me = vm.addr(vm.envUint("PRIVATE_KEY"));

        (bool isProtected,,) = hook.status();
        int256 answer;
        if (isProtected) {
            (, answer,,,) = FEED.getRoundData(hook.findRound());
        } else {
            (, answer,,,) = FEED.latestRoundData();
        }
        uint160 sqrtRef = uint160(FixedPointMathLib.sqrt((uint256(1e8) << 192) / uint256(answer)));
        int24 refTick = TickMath.getTickAtSqrtPrice(sqrtRef);
        uint160 sqrtInit = TickMath.getSqrtPriceAtTick(refTick + offsetTicks);

        // Three quarters of each balance goes into the position; the rest pays for the demo swaps.
        uint256 budget0 = IERC20Like(USDC).balanceOf(me) * 3 / 4;
        uint256 budget1 = IERC20Like(EURC).balanceOf(me) * 3 / 4;
        uint128 liquidity = LiquidityAmounts.getLiquidityForAmounts(
            sqrtInit,
            TickMath.getSqrtPriceAtTick(refTick - RANGE_TICKS),
            TickMath.getSqrtPriceAtTick(refTick + RANGE_TICKS),
            budget0,
            budget1
        );
        require(liquidity > 0, "no tokens to provide");

        bytes memory actions = abi.encodePacked(uint8(Actions.MINT_POSITION), uint8(Actions.SETTLE_PAIR));
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(
            key,
            refTick - RANGE_TICKS,
            refTick + RANGE_TICKS,
            uint256(liquidity),
            // The mint reverts if it would take more than the budget, which is what happens when the pool
            // price is not the one this script just set.
            uint128(budget0 + budget0 / 1000 + 2),
            uint128(budget1 + budget1 / 1000 + 2),
            me,
            bytes("")
        );
        params[1] = abi.encode(key.currency0, key.currency1);
        uint256 tokenId = POSM.nextTokenId();

        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        MANAGER.initialize(key, sqrtInit);
        POSM.modifyLiquidities(abi.encode(actions, params), block.timestamp + 1 hours);
        if (isProtected) hook.freeze(hook.findRound());
        vm.stopBroadcast();

        console2.log("SEANS_TOKEN_ID", tokenId);
        console2.log("reference tick", refTick);
        console2.log("liquidity", uint256(liquidity));
        console2.logBytes32(PoolId.unwrap(key.toId()));
    }

    /// @notice Stage 4: the demo transactions while the session is protected and the pool sits above the band.
    /// A corrective swap that stays outside, a corrective swap into the band, an in-band swap, and the
    /// removal of a tenth of the liquidity.
    function demo() external onFuji {
        SeansHook hook = SeansHook(vm.envAddress("SEANS_HOOK"));
        uint256 tokenId = vm.envUint("SEANS_TOKEN_ID");
        PoolKey memory key = _key(address(hook));
        PoolId id = key.toId();
        address me = vm.addr(vm.envUint("PRIVATE_KEY"));

        (bool isProtected, uint48 closeTs,) = hook.status();
        (uint48 frozenClose,, uint160 lo, uint160 hi) = hook.frozen();
        require(isProtected && frozenClose == closeTs, "session not protected with a frozen reference");
        (uint160 price,,,) = MANAGER.getSlot0(id);
        require(price > hi, "pool is not above the band");
        uint128 liquidity = MANAGER.getLiquidity(id);

        // Still above the band afterwards: a third of the way to the upper edge.
        uint160 target1 = price - (price - hi) / 3;
        // Then into the band, three quarters of the way up from the lower edge.
        uint160 target2 = lo + (hi - lo) / 4 * 3;
        // Then a small move in the other direction that stays inside.
        uint160 target3 = lo + (hi - lo) / 8 * 7;

        uint128 in1 = _grossUp(SqrtPriceMath.getAmount0Delta(target1, price, liquidity, true));
        uint128 in2 = _grossUp(SqrtPriceMath.getAmount0Delta(target2, target1, liquidity, true));
        uint128 in3 = _grossUp(SqrtPriceMath.getAmount1Delta(target2, target3, liquidity, true)) / 2;

        bytes memory actions = abi.encodePacked(uint8(Actions.DECREASE_LIQUIDITY), uint8(Actions.TAKE_PAIR));
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(tokenId, uint256(POSM.getPositionLiquidity(tokenId) / 10), uint128(0), uint128(0), bytes(""));
        params[1] = abi.encode(key.currency0, key.currency1, me);

        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        _swap(key, true, in1, me); // corrective, still outside the band
        _swap(key, true, in2, me); // corrective, into the band
        _swap(key, false, in3, me); // in band
        POSM.modifyLiquidities(abi.encode(actions, params), block.timestamp + 1 hours);
        vm.stopBroadcast();

        (uint160 endPrice,,,) = MANAGER.getSlot0(id);
        require(endPrice >= lo && endPrice <= hi, "demo did not end inside the band");
        console2.log("swap inputs (USDC, USDC, EURC)", in1, in2, in3);
    }

    /// @dev Adds the protected LP fee on top of the amount the price move itself needs.
    function _grossUp(uint256 amount) internal pure returns (uint128) {
        return uint128(amount * 1e6 / (1e6 - PROTECTED_FEE) + 1);
    }

    function _swap(PoolKey memory key, bool zeroForOne, uint128 amountIn, address recipient) internal {
        ROUTER.exactInputSingle(
            IOrganizerRouter.ExactInputSingleParams({
                key: key,
                zeroForOne: zeroForOne,
                amountIn: amountIn,
                amountOutMinimum: 1,
                recipient: recipient,
                deadline: block.timestamp + 1 hours,
                hookData: ""
            })
        );
    }
}
