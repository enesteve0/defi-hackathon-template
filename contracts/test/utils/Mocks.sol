// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

import {IAggregatorV3} from "../../src/interfaces/IAggregatorV3.sol";

/// @notice A feed whose rounds the test sets by hand. Unset rounds report zeros, as the live proxy does.
contract MockFeed is IAggregatorV3 {
    struct Round {
        int256 answer;
        uint256 updatedAt;
    }

    /// @dev How `latestRoundData` misbehaves, for the tests of a broken feed.
    enum Mode {
        Normal,
        Reverts,
        ReturnsNothing,
        BurnsGas
    }

    uint8 public decimals = 8;
    uint80 public latestId;
    bool public reverts;
    Mode public mode;
    mapping(uint80 => Round) public rounds;

    function setDecimals(uint8 d) external {
        decimals = d;
    }

    function setReverts(bool r) external {
        reverts = r;
    }

    function setMode(Mode m) external {
        mode = m;
    }

    /// @dev Sets a round and makes it the latest when its id is the highest so far.
    function setRound(uint80 id, int256 answer, uint256 updatedAt) external {
        rounds[id] = Round(answer, updatedAt);
        if (id > latestId) latestId = id;
    }

    function setLatest(uint80 id) external {
        latestId = id;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!reverts && mode != Mode.Reverts, "feed down");
        if (mode == Mode.ReturnsNothing) {
            assembly {
                return(0, 0)
            }
        }
        if (mode == Mode.BurnsGas) {
            uint256 waste;
            while (true) {
                waste = uint256(keccak256(abi.encode(waste)));
            }
        }
        Round memory r = rounds[latestId];
        return (latestId, r.answer, r.updatedAt, r.updatedAt, latestId);
    }

    function getRoundData(uint80 id) external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!reverts, "feed down");
        // A round id in another phase reverts on the live proxy.
        require(id >> 64 == latestId >> 64, "no data present");
        Round memory r = rounds[id];
        return (id, r.answer, r.updatedAt, r.updatedAt, id);
    }
}

/// @notice Stands in for the PoolManager where only the pool price matters. `StateLibrary.getSlot0` reads the
/// price from `extsload`, so the test can set the price a swap starts from and the price it ends at.
contract FakeManager {
    uint160 public sqrtPriceX96;

    function setPrice(uint160 p) external {
        sqrtPriceX96 = p;
    }

    function extsload(bytes32) external view returns (bytes32) {
        return bytes32(uint256(sqrtPriceX96));
    }

    /// @dev Calls both swap callbacks inside one call, as the PoolManager does inside one unlock. The hook
    /// keeps the start price in transient storage, which only lives for the duration of a transaction.
    function swap(IHooks hook, PoolKey calldata key, SwapParams calldata params, uint160 startPrice, uint160 endPrice)
        external
        returns (uint24 fee)
    {
        sqrtPriceX96 = startPrice;
        (,, fee) = hook.beforeSwap(msg.sender, key, params, "");
        sqrtPriceX96 = endPrice;
        hook.afterSwap(msg.sender, key, params, BalanceDelta.wrap(0), "");
    }
}

contract TokenWithDecimals {
    uint8 public immutable decimals;

    constructor(uint8 d) {
        decimals = d;
    }
}
