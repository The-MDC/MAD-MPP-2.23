// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @notice The slice of MADOptimisticOracle a PlayVault reads. Read-only: a vault
 *         never calls a state-changing oracle function, and the oracle holds no
 *         reference to any vault.
 *
 *         `assertions` is the auto-generated getter of MADOptimisticOracle's
 *         public `assertions` mapping; the tuple order mirrors its Assertion
 *         struct and must stay in step with it.
 */
interface IPlayOracle {
    function getResolvedOutcome(bytes32 questionId) external view returns (bool resolved, int256 outcome);

    function assertions(bytes32 questionId)
        external
        view
        returns (
            address asserter,
            address disputer,
            int256 proposedOutcome,
            int256 settledOutcome,
            uint256 bond,
            uint64 assertedAt,
            uint64 liveness,
            uint8 status, // 0 None, 1 Asserted, 2 Disputed, 3 Resolved
            bool asserterWon,
            int256 disputerOutcome
        );
}
