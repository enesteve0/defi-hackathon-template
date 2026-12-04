// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice What Seans adds on top of the Uniswap v4 hook callbacks.
interface ISeansHook {
    /// @notice The reference for one closure. It counts only while `closeTs` equals the current closure.
    /// @param closeTs Start of the closure this reference belongs to (a Friday 22:00 UTC timestamp).
    /// @param roundId Chainlink round that was frozen.
    /// @param lo Lower band edge as a sqrtPriceX96.
    /// @param hi Upper band edge as a sqrtPriceX96.
    struct Frozen {
        uint48 closeTs;
        uint80 roundId;
        uint160 lo;
        uint160 hi;
    }

    /// @notice A closure received its reference. It is never revised afterwards.
    event ReferenceFrozen(
        uint48 indexed closeTs, uint80 indexed roundId, int256 answer, uint256 updatedAt, uint160 lo, uint160 hi
    );

    /// @notice A protected swap ended outside the band without ending strictly closer on the same side.
    error OutsideBand(uint160 startPrice, uint160 endPrice, uint160 lo, uint160 hi);
    /// @notice No eligible pre-close round could be established. Swaps stop; liquidity removal stays open.
    error ReferenceUnavailable();
    /// @notice `freeze` was called while the session is open.
    error SessionOpen();
    /// @notice The round is not the last one published before the close.
    error RoundNotEligible(uint80 roundId);
    /// @notice Only the one pool fixed at construction may use this hook.
    error PoolNotAllowed();
    /// @notice The pool may be initialized only by the account named at construction.
    error InitializerOnly();
    /// @notice A callback was called by something other than the PoolManager.
    error NotPoolManager();
    /// @notice A callback this hook holds no permission for.
    error HookNotImplemented();
    /// @notice The feed or the tokens do not have the decimals the price conversion assumes.
    error UnexpectedDecimals();

    /// @notice Freezes `roundId` as the reference of the current closure. Anyone may call it.
    /// @dev Accepted when the round was published before the close and is either the feed's latest round or is
    /// followed, in the same phase, by a round published at or after the close. A second call in the same
    /// closure does nothing.
    function freeze(uint80 roundId) external;

    /// @notice The round `freeze` would accept right now, found by walking back from the latest round.
    function findRound() external view returns (uint80 roundId);

    /// @notice Whether swaps are band-protected now, and the closure the current time belongs to.
    /// @return isProtected True inside the closure, and after it until the feed publishes a fresh round.
    /// @return closeTs The most recent Friday 22:00 UTC.
    /// @return openTs The scheduled reopen that follows it (Sunday 22:00 UTC).
    function status() external view returns (bool isProtected, uint48 closeTs, uint48 openTs);

    function frozen() external view returns (uint48 closeTs, uint80 roundId, uint160 lo, uint160 hi);
}
