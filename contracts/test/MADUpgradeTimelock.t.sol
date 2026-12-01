// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MADUpgradeTimelock} from "../src/MADUpgradeTimelock.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

contract TimelockTarget {
    uint256 public value;

    function set(uint256 v) external {
        value = v;
    }
}

contract MADUpgradeTimelockTest is Test {
    MADUpgradeTimelock internal tl;
    TimelockTarget internal target;
    address internal proposer = address(0xA11CE);
    address internal executor = address(0xB0B);
    address internal safe = address(0x5AFE);
    address internal stranger = address(0xBAD);
    bytes32 internal constant NO_PREDECESSOR = bytes32(0);

    function setUp() public {
        address[] memory proposers = new address[](1);
        proposers[0] = proposer;
        address[] memory executors = new address[](1);
        executors[0] = executor;
        tl = new MADUpgradeTimelock(24 hours, proposers, executors, safe);
        target = new TimelockTarget();
    }

    function _schedule(bytes32 salt, uint256 delay) internal returns (bytes memory payload, bytes32 id) {
        payload = abi.encodeCall(TimelockTarget.set, (7));
        vm.prank(proposer);
        tl.schedule(address(target), 0, payload, NO_PREDECESSOR, salt, delay);
        id = tl.hashOperation(address(target), 0, payload, NO_PREDECESSOR, salt);
    }

    function _executeAfterDelay(bytes memory payload, bytes32 salt, uint256 delay) internal {
        vm.warp(block.timestamp + delay);
        vm.prank(executor);
        tl.execute(address(target), 0, payload, NO_PREDECESSOR, salt);
    }

    /* ── the delay is always 24 to 48 hours ─────────────────────────────────────────────────────────────── */

    function test_constructorAcceptsTheBounds() public {
        address[] memory p = new address[](1);
        p[0] = proposer;
        address[] memory e = new address[](1);
        e[0] = executor;
        assertEq(new MADUpgradeTimelock(24 hours, p, e, safe).getMinDelay(), 24 hours);
        assertEq(new MADUpgradeTimelock(48 hours, p, e, safe).getMinDelay(), 48 hours);
        assertEq(new MADUpgradeTimelock(36 hours, p, e, safe).getMinDelay(), 36 hours);
    }

    function test_constructorRejectsOutOfBounds() public {
        address[] memory p = new address[](1);
        p[0] = proposer;
        address[] memory e = new address[](1);
        e[0] = executor;
        vm.expectRevert(abi.encodeWithSelector(MADUpgradeTimelock.DelayOutOfBounds.selector, 24 hours - 1));
        new MADUpgradeTimelock(24 hours - 1, p, e, safe);
        vm.expectRevert(abi.encodeWithSelector(MADUpgradeTimelock.DelayOutOfBounds.selector, 48 hours + 1));
        new MADUpgradeTimelock(48 hours + 1, p, e, safe);
        vm.expectRevert(MADUpgradeTimelock.ZeroAddress.selector);
        new MADUpgradeTimelock(24 hours, p, e, address(0));
    }

    function test_neitherAnAdminNorAStrangerCanChangeTheDelay() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(TimelockController.TimelockUnauthorizedCaller.selector, stranger));
        tl.updateDelay(36 hours);
    }

    function test_theDelayCanMoveInsideTheBoundsOnlyThroughTheTimelock() public {
        bytes32 salt = bytes32("delay-ok");
        bytes memory ok = abi.encodeCall(MADUpgradeTimelock.updateDelay, (36 hours));
        vm.prank(proposer);
        tl.schedule(address(tl), 0, ok, NO_PREDECESSOR, salt, 24 hours);
        vm.warp(block.timestamp + 24 hours);
        vm.prank(executor);
        tl.execute(address(tl), 0, ok, NO_PREDECESSOR, salt);
        assertEq(tl.getMinDelay(), 36 hours);

        bytes32 salt2 = bytes32("delay-bad");
        bytes memory bad = abi.encodeCall(MADUpgradeTimelock.updateDelay, (72 hours));
        vm.prank(proposer);
        tl.schedule(address(tl), 0, bad, NO_PREDECESSOR, salt2, 36 hours);
        vm.warp(block.timestamp + 36 hours);
        vm.prank(executor);
        vm.expectRevert();
        tl.execute(address(tl), 0, bad, NO_PREDECESSOR, salt2);
        assertEq(tl.getMinDelay(), 36 hours);
    }

    /* ── the delay is real ──────────────────────────────────────────────────────────────────────────────── */

    function test_cannotScheduleBelowTheMinimum() public {
        vm.prank(proposer);
        vm.expectRevert();
        tl.schedule(address(target), 0, abi.encodeCall(TimelockTarget.set, (7)), NO_PREDECESSOR, bytes32("s"), 23 hours);
    }

    function test_cannotExecuteEarlyButCanAfterTheDelay() public {
        bytes32 salt = bytes32("early");
        (bytes memory payload,) = _schedule(salt, 24 hours);
        vm.warp(block.timestamp + 24 hours - 1);
        vm.prank(executor);
        vm.expectRevert();
        tl.execute(address(target), 0, payload, NO_PREDECESSOR, salt);
        vm.warp(block.timestamp + 1);
        vm.prank(executor);
        tl.execute(address(target), 0, payload, NO_PREDECESSOR, salt);
        assertEq(target.value(), 7);
    }

    /* ── the emergency multisig ─────────────────────────────────────────────────────────────────────────── */

    function test_theMultisigCanCancelAPendingUpgrade() public {
        bytes32 salt = bytes32("cancel");
        (bytes memory payload, bytes32 id) = _schedule(salt, 24 hours);
        vm.prank(safe);
        tl.cancel(id);
        vm.warp(block.timestamp + 24 hours);
        vm.prank(executor);
        vm.expectRevert();
        tl.execute(address(target), 0, payload, NO_PREDECESSOR, salt);
        assertEq(target.value(), 0);
    }

    function test_aStrangerCannotCancelOrFreeze() public {
        (, bytes32 id) = _schedule(bytes32("x"), 24 hours);
        vm.prank(stranger);
        vm.expectRevert();
        tl.cancel(id);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(MADUpgradeTimelock.NotEmergencyMultisig.selector, stranger));
        tl.emergencyFreeze();
    }

    function test_aFreezeBlocksExecutionAndEndsOnItsOwn() public {
        bytes32 salt = bytes32("freeze");
        (bytes memory payload,) = _schedule(salt, 24 hours);
        vm.warp(block.timestamp + 24 hours);
        vm.prank(safe);
        tl.emergencyFreeze();
        uint256 until = tl.frozenUntil();
        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(MADUpgradeTimelock.Frozen.selector, until));
        tl.execute(address(target), 0, payload, NO_PREDECESSOR, salt);
        // 7 days later the freeze is over and the upgrade goes through: a freeze can slow, never stop.
        vm.warp(until);
        vm.prank(executor);
        tl.execute(address(target), 0, payload, NO_PREDECESSOR, salt);
        assertEq(target.value(), 7);
    }

    function test_theMultisigCanEndAFreezeEarlyButNotRefreezeAtOnce() public {
        vm.prank(safe);
        tl.emergencyFreeze();
        vm.prank(safe);
        tl.emergencyUnfreeze();
        assertEq(tl.frozenUntil(), 0);
        uint256 allowedAt = tl.nextFreezeAllowedAt(); // read first: a view call in the arguments would consume the prank
        vm.prank(safe);
        vm.expectRevert(abi.encodeWithSelector(MADUpgradeTimelock.FreezeCoolingDown.selector, allowedAt));
        tl.emergencyFreeze();
        vm.warp(allowedAt);
        vm.prank(safe);
        tl.emergencyFreeze();
        assertGt(tl.frozenUntil(), block.timestamp);
    }

    function test_theMultisigCanOnlyBeReplacedThroughTheTimelock() public {
        address next = address(0xFEED);
        vm.prank(safe);
        vm.expectRevert(abi.encodeWithSelector(TimelockController.TimelockUnauthorizedCaller.selector, safe));
        tl.setEmergencyMultisig(next);

        bytes32 salt = bytes32("rotate");
        bytes memory payload = abi.encodeCall(MADUpgradeTimelock.setEmergencyMultisig, (next));
        vm.prank(proposer);
        tl.schedule(address(tl), 0, payload, NO_PREDECESSOR, salt, 24 hours);
        vm.warp(block.timestamp + 24 hours);
        vm.prank(executor);
        tl.execute(address(tl), 0, payload, NO_PREDECESSOR, salt);

        assertEq(tl.emergencyMultisig(), next);
        assertTrue(tl.hasRole(tl.CANCELLER_ROLE(), next));
        assertFalse(tl.hasRole(tl.CANCELLER_ROLE(), safe));
    }
}
