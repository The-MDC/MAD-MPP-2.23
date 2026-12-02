// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

/**
 * @title MADUpgradeTimelock
 * @notice The delay between deciding an upgrade and it happening, with an emergency multisig that can stop one.
 *
 * Founder, 2026-12-01: the upgrade timelock is 24 to 48 hours (the 2025-10-04 Dev Scope said a flat 48), with an
 * emergency multisig. So:
 *   - the minimum delay is always inside [24 hours, 48 hours]: the constructor and `updateDelay` both enforce it;
 *   - there is no admin: changing the delay, the multisig or any role goes through this timelock itself;
 *   - the emergency multisig (a Safe, 3 of 5 per the Dev Scope; the threshold lives in the Safe, not here) holds
 *     CANCELLER_ROLE, so it can cancel any pending upgrade at once;
 *   - it can also FREEZE execution for at most 7 days at a time, with a 1-day cooldown after a freeze ends, so a
 *     compromised or hasty multisig can slow upgrades but never stop them for good: governance always has a
 *     window to replace it (setEmergencyMultisig, through the timelock).
 * It cannot propose, execute or move funds. Pausing the market contracts themselves is each contract's own
 * PAUSER_ROLE, given to the same multisig at deployment.
 */
contract MADUpgradeTimelock is TimelockController {
    uint256 public constant MIN_DELAY_FLOOR = 24 hours;
    uint256 public constant MIN_DELAY_CEILING = 48 hours;
    uint256 public constant FREEZE_MAX = 7 days;
    uint256 public constant FREEZE_COOLDOWN = 1 days;

    address public emergencyMultisig;
    uint256 public frozenUntil;
    uint256 public nextFreezeAllowedAt;

    error DelayOutOfBounds(uint256 delay);
    error NotEmergencyMultisig(address caller);
    error Frozen(uint256 until);
    error FreezeCoolingDown(uint256 until);
    error ZeroAddress();

    event EmergencyMultisigChanged(address indexed previous, address indexed next);
    event EmergencyFrozen(address indexed by, uint256 until);
    event EmergencyUnfrozen(address indexed by);

    constructor(uint256 minDelay, address[] memory proposers, address[] memory executors, address emergencyMultisig_)
        TimelockController(minDelay, proposers, executors, address(0))
    {
        if (minDelay < MIN_DELAY_FLOOR || minDelay > MIN_DELAY_CEILING) revert DelayOutOfBounds(minDelay);
        if (emergencyMultisig_ == address(0)) revert ZeroAddress();
        emergencyMultisig = emergencyMultisig_;
        _grantRole(CANCELLER_ROLE, emergencyMultisig_);
        emit EmergencyMultisigChanged(address(0), emergencyMultisig_);
    }

    modifier onlyEmergency() {
        if (msg.sender != emergencyMultisig) revert NotEmergencyMultisig(msg.sender);
        _;
    }

    /// @notice Stop all execution for up to 7 days. Only the emergency multisig, and not again until a day after.
    function emergencyFreeze() external onlyEmergency {
        if (block.timestamp < nextFreezeAllowedAt) revert FreezeCoolingDown(nextFreezeAllowedAt);
        uint256 until = block.timestamp + FREEZE_MAX;
        frozenUntil = until;
        nextFreezeAllowedAt = until + FREEZE_COOLDOWN;
        emit EmergencyFrozen(msg.sender, until);
    }

    /// @notice End a freeze early. Only the emergency multisig. The cooldown before the next freeze still stands.
    function emergencyUnfreeze() external onlyEmergency {
        frozenUntil = 0;
        emit EmergencyUnfrozen(msg.sender);
    }

    /// @notice Replace the emergency multisig. Only through this timelock itself (a scheduled, delayed operation).
    function setEmergencyMultisig(address next) external {
        if (msg.sender != address(this)) revert TimelockUnauthorizedCaller(msg.sender);
        if (next == address(0)) revert ZeroAddress();
        address previous = emergencyMultisig;
        _revokeRole(CANCELLER_ROLE, previous);
        emergencyMultisig = next;
        _grantRole(CANCELLER_ROLE, next);
        emit EmergencyMultisigChanged(previous, next);
    }

    /// @inheritdoc TimelockController
    function updateDelay(uint256 newDelay) public override {
        if (newDelay < MIN_DELAY_FLOOR || newDelay > MIN_DELAY_CEILING) revert DelayOutOfBounds(newDelay);
        super.updateDelay(newDelay);
    }

    /// @inheritdoc TimelockController
    function execute(address target, uint256 value, bytes calldata payload, bytes32 predecessor, bytes32 salt)
        public
        payable
        override
    {
        _requireNotFrozen();
        super.execute(target, value, payload, predecessor, salt);
    }

    /// @inheritdoc TimelockController
    function executeBatch(
        address[] calldata targets,
        uint256[] calldata values,
        bytes[] calldata payloads,
        bytes32 predecessor,
        bytes32 salt
    ) public payable override {
        _requireNotFrozen();
        super.executeBatch(targets, values, payloads, predecessor, salt);
    }

    function _requireNotFrozen() internal view {
        if (block.timestamp < frozenUntil) revert Frozen(frozenUntil);
    }
}
