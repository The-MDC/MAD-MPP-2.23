// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MADOptimisticOracle} from "../../src/MADOptimisticOracle.sol";
import {PlayRouter} from "../../src/plays/PlayRouter.sol";
import {PlayVault} from "../../src/plays/PlayVault.sol";
import {PlayTypes} from "../../src/plays/PlayTypes.sol";
import {MockMADx} from "../MockMADx.sol";
import {MockUSDC, MockSmartWallet} from "./PlayMocks.sol";

/**
 * Acceptance tests for the play custody spec, one block per numbered item.
 * Item 5 (embedded-wallet withdrawal policy) is enforced off-chain by the wallet
 * policy, so its acceptance test is verify/lib/plays/wallet-policy.test.ts; the
 * on-chain half (a wallet can move what it holds with no operator) is here too.
 */
contract PlayAcceptanceTest is Test {
    MockUSDC usdc;
    MockMADx madx;
    MADOptimisticOracle oracle;
    PlayRouter router;
    PlayVault vault;

    address treasury = makeAddr("treasury");
    address operator = makeAddr("operator");
    address asserter = makeAddr("asserter");

    uint256 aliceKey = 0xA11CE; // injected EIP-1193 wallet (EOA)
    uint256 bobKey = 0xB0B; // injected EIP-1193 wallet (EOA)
    uint256 carolKey = 0xCA201; // signer of the embedded smart-account wallet
    address alice;
    address bob;
    MockSmartWallet carolWallet;

    bytes32 constant Q = keccak256("MAD Gambit: will X happen by T?");
    uint64 constant MIN_LIVENESS = 2 hours;
    uint64 close;

    function setUp() public {
        alice = vm.addr(aliceKey);
        bob = vm.addr(bobKey);
        carolWallet = new MockSmartWallet(vm.addr(carolKey));

        usdc = new MockUSDC();
        madx = new MockMADx();
        oracle = new MADOptimisticOracle(address(madx), treasury); // owner = this test (the operator's oracle key)
        router = new PlayRouter(address(usdc), address(oracle), treasury, operator, MIN_LIVENESS);

        close = uint64(block.timestamp + 1 days);
        vm.prank(operator);
        vault = PlayVault(router.createMarket(Q, 2, close));

        _fund(alice, 1_000e6);
        _fund(bob, 1_000e6);
        _fund(address(carolWallet), 1_000e6);
        vm.prank(address(carolWallet));
        usdc.approve(address(router), type(uint256).max);

        madx.mint(asserter, 1_000_000 ether);
        vm.prank(asserter);
        madx.approve(address(oracle), type(uint256).max);
    }

    /* ───────────────────────────── helpers ───────────────────────────── */

    function _fund(address who, uint256 amount) internal {
        usdc.mint(who, amount);
        vm.prank(who);
        usdc.approve(address(router), type(uint256).max);
    }

    function _play(address player, address market, uint8 outcome, uint256 stake, uint256 nonce)
        internal
        view
        returns (PlayTypes.Play memory)
    {
        return PlayTypes.Play({
            player: player,
            market: market,
            outcome: outcome,
            stake: stake,
            nonce: nonce,
            deadline: block.timestamp + 10 minutes
        });
    }

    function _sign(uint256 key, PlayTypes.Play memory p) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, router.orderIdOf(p));
        return abi.encodePacked(r, s, v);
    }

    function _submit(uint256 key, PlayTypes.Play memory p) internal returns (bytes32) {
        return router.submitPlay(p, _sign(key, p));
    }

    /// Resolve the oracle question after close, the permissionless way.
    function _resolve(int256 outcome) internal {
        vm.warp(close);
        vm.prank(asserter);
        oracle.assertOutcome(Q, outcome, 100 ether);
        vm.warp(block.timestamp + MIN_LIVENESS);
        oracle.settle(Q);
    }

    /// The EIP-712 digest computed independently of the router, from the spec.
    function _expectedDigest(PlayTypes.Play memory p) internal view returns (bytes32) {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("MAD Gambit Plays"),
                keccak256("1"),
                block.chainid,
                address(router)
            )
        );
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256(
                    "Play(address player,address market,uint8 outcome,uint256 stake,uint256 nonce,uint256 deadline)"
                ),
                p.player,
                p.market,
                p.outcome,
                p.stake,
                p.nonce,
                p.deadline
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", domain, structHash));
    }

    /* ═════════════ 1. ONE ORDER INTERFACE, TWO FUNDING PATHS ═════════════ */

    function test_Item1_InjectedAndEmbeddedWalletsShareOneOrderFormatAndOneCall() public {
        // Same struct, same domain, same digest formula for both wallets.
        PlayTypes.Play memory injected = _play(alice, address(vault), 0, 100e6, 1);
        PlayTypes.Play memory embedded = _play(address(carolWallet), address(vault), 0, 100e6, 1);
        assertEq(router.orderIdOf(injected), _expectedDigest(injected));
        assertEq(router.orderIdOf(embedded), _expectedDigest(embedded));

        // Injected EOA: ECDSA. Embedded smart account: ERC-1271. Same call.
        router.submitPlay(injected, _sign(aliceKey, injected));
        router.submitPlay(embedded, _sign(carolKey, embedded));

        // Downstream sees two identical positions; nothing records the wallet kind.
        assertEq(vault.stakeOf(alice, 0), vault.stakeOf(address(carolWallet), 0));
        assertEq(vault.playerTotal(alice), vault.playerTotal(address(carolWallet)));

        // ...and settlement treats them identically.
        PlayTypes.Play memory loser = _play(bob, address(vault), 1, 100e6, 1);
        _submit(bobKey, loser);
        _resolve(0);
        vault.settle();
        assertEq(vault.pendingPayout(alice), vault.pendingPayout(address(carolWallet)));
        assertGt(vault.pendingPayout(alice), 100e6);
    }

    function test_Item1_WrongSignerRejectedOnBothPaths() public {
        PlayTypes.Play memory injected = _play(alice, address(vault), 0, 100e6, 1);
        PlayTypes.Play memory embedded = _play(address(carolWallet), address(vault), 0, 100e6, 1);
        bytes memory bobSigInjected = _sign(bobKey, injected);
        bytes memory bobSigEmbedded = _sign(bobKey, embedded);
        vm.expectRevert(PlayRouter.BadSignature.selector);
        router.submitPlay(injected, bobSigInjected);
        vm.expectRevert(PlayRouter.BadSignature.selector);
        router.submitPlay(embedded, bobSigEmbedded);
    }

    /* ═════════════ 2. ESCROW IS A CONTRACT, NOT A BALANCE ═════════════ */

    function _stakeThree() internal {
        _submit(aliceKey, _play(alice, address(vault), 0, 300e6, 1));
        _submit(bobKey, _play(bob, address(vault), 1, 200e6, 1));
        router.submitPlay(
            _play(address(carolWallet), address(vault), 0, 100e6, 1),
            _sign(carolKey, _play(address(carolWallet), address(vault), 0, 100e6, 1))
        );
    }

    function test_Item2_StakeIsHeldInThePerMarketVault() public {
        _stakeThree();
        assertEq(usdc.balanceOf(address(vault)), 600e6);
        assertEq(usdc.balanceOf(address(router)), 0);
        assertEq(usdc.balanceOf(operator), 0);
        assertEq(vault.totalStaked(), 600e6);
        assertEq(vault.questionId(), Q);
        assertEq(vault.router(), address(router));
        // A second market gets its own vault; the first vault's money is not shared.
        vm.prank(operator);
        address other = router.createMarket(keccak256("other question"), 2, close);
        assertTrue(other != address(vault));
        assertEq(usdc.balanceOf(other), 0);
    }

    function test_Item2_NoAdminSweepOrUpgradeSurface() public {
        _stakeThree();
        bytes[] memory calls = new bytes[](14);
        calls[0] = abi.encodeWithSignature("owner()");
        calls[1] = abi.encodeWithSignature("sweep(address)", operator);
        calls[2] = abi.encodeWithSignature("withdraw(uint256)", 600e6);
        calls[3] = abi.encodeWithSignature("withdraw(address,uint256)", operator, 600e6);
        calls[4] = abi.encodeWithSignature("emergencyWithdraw()");
        calls[5] = abi.encodeWithSignature("rescueTokens(address,address,uint256)", address(usdc), operator, 600e6);
        calls[6] = abi.encodeWithSignature("migrate(address)", operator);
        calls[7] = abi.encodeWithSignature("upgradeTo(address)", operator);
        calls[8] = abi.encodeWithSignature("upgradeToAndCall(address,bytes)", operator, "");
        calls[9] = abi.encodeWithSignature("setTreasury(address)", operator);
        calls[10] = abi.encodeWithSignature("transferOwnership(address)", operator);
        calls[11] = abi.encodeWithSignature("pause()");
        calls[12] = abi.encodeWithSignature("resolve(uint256,int256)", 0, int256(0));
        calls[13] = abi.encodeWithSignature("cancelMarket(uint256)", 0);

        address[3] memory callers = [operator, address(router), address(this)];
        for (uint256 c; c < callers.length; c++) {
            for (uint256 i; i < calls.length; i++) {
                vm.prank(callers[c]);
                (bool okVault,) = address(vault).call(calls[i]);
                assertFalse(okVault, "vault exposes an admin/sweep/upgrade function");
                vm.prank(callers[c]);
                (bool okRouter,) = address(router).call(calls[i]);
                assertFalse(okRouter, "router exposes an admin/sweep/upgrade function");
            }
        }
        assertEq(usdc.balanceOf(address(vault)), 600e6);
    }

    /// Before resolution, NO caller with ANY calldata can move a single unit out.
    function testFuzz_Item2_NothingLeavesBeforeResolution(address caller, bytes calldata data, bool afterClose)
        public
    {
        vm.assume(caller != address(vm));
        _stakeThree();
        if (afterClose) vm.warp(close + 1);
        vm.prank(caller);
        (bool ok,) = address(vault).call(data);
        if (ok) emit log("call succeeded; balance must still be intact");
        assertEq(usdc.balanceOf(address(vault)), 600e6);
        assertEq(uint256(vault.state()), uint256(PlayVault.State.Open));
    }

    /// The router can only ADD positions, and only for USDC that actually arrived.
    function test_Item2_RouterCannotRecordUnfundedStake() public {
        vm.expectRevert(PlayVault.StakeNotReceived.selector);
        vm.prank(address(router));
        vault.recordPlay(operator, 0, 1_000e6);
        vm.expectRevert(PlayVault.NotRouter.selector);
        vm.prank(operator);
        vault.recordPlay(operator, 0, 1);
    }

    /// Route 1: settlement. Every unit is accounted for: rake + payouts + dust.
    function test_Item2_ExitRouteOne_Settlement() public {
        _stakeThree();
        _resolve(0);
        vault.settle();
        uint256 a = vault.claim(alice);
        uint256 c = vault.claim(address(carolWallet));
        vm.expectRevert(PlayVault.NothingOwed.selector);
        vault.claim(bob); // losing side
        uint256 rake = (600e6 * 188) / 10_000;
        assertEq(usdc.balanceOf(treasury), rake);
        assertEq(a, (300e6 * (600e6 - rake)) / 400e6);
        assertEq(c, (100e6 * (600e6 - rake)) / 400e6);
        assertEq(a + c + rake + usdc.balanceOf(address(vault)), 600e6);
        assertLe(usdc.balanceOf(address(vault)), 1); // rounding dust only
        // No second route out once settled: refunds are closed.
        vm.expectRevert(PlayVault.NotRefunding.selector);
        vault.refund(bob);
    }

    /// Route 2: refund when the oracle's answer is not a valid outcome of this market.
    function test_Item2_ExitRouteTwo_RefundOnNoValidOutcome() public {
        _stakeThree();
        _resolve(7); // 2-outcome market; 7 is no valid outcome
        vault.settle();
        assertEq(uint256(vault.state()), uint256(PlayVault.State.Refunding));
        assertEq(vault.refund(alice), 300e6);
        assertEq(vault.refund(bob), 200e6);
        assertEq(vault.refund(address(carolWallet)), 100e6);
        assertEq(usdc.balanceOf(treasury), 0); // no rake on a refund
        assertEq(usdc.balanceOf(address(vault)), 0);
        vm.expectRevert(PlayVault.NotSettled.selector);
        vault.claim(alice);
    }

    function test_Item2_RefundWhenNobodyBackedTheWinner() public {
        _submit(aliceKey, _play(alice, address(vault), 0, 300e6, 1));
        _resolve(1);
        vault.settle();
        assertEq(uint256(vault.state()), uint256(PlayVault.State.Refunding));
        assertEq(vault.refund(alice), 300e6);
    }

    /// An operator-controlled oracle shortcut (liveness 0) cannot pay winners;
    /// the vault treats it as no valid outcome and refunds everyone.
    function test_Item2_OracleLivenessShortcutCannotPayOut() public {
        _stakeThree();
        oracle.setDefaultLiveness(0); // this test contract is the oracle owner
        vm.warp(close);
        vm.prank(asserter);
        oracle.assertOutcome(Q, 1, 100 ether);
        oracle.settle(Q);
        vault.settle();
        assertEq(uint256(vault.state()), uint256(PlayVault.State.Refunding));
        assertEq(usdc.balanceOf(treasury), 0);
    }

    /// An answer asserted before close is not accepted, and plays stop the moment
    /// anyone asserts (no late plays on a known answer).
    function test_Item2_EarlyAssertionStopsPlaysAndForcesRefund() public {
        _submit(aliceKey, _play(alice, address(vault), 0, 300e6, 1));
        vm.prank(asserter);
        oracle.assertOutcome(Q, 0, 100 ether);
        PlayTypes.Play memory late = _play(bob, address(vault), 0, 100e6, 1);
        bytes memory sig = _sign(bobKey, late);
        vm.expectRevert(PlayVault.OutcomeAlreadyAsserted.selector);
        router.submitPlay(late, sig);

        vm.warp(close + MIN_LIVENESS);
        oracle.settle(Q);
        vault.settle();
        assertEq(uint256(vault.state()), uint256(PlayVault.State.Refunding));
        assertEq(vault.refund(alice), 300e6);
    }

    function test_Item2_NoPlaysAfterClose() public {
        vm.warp(close);
        PlayTypes.Play memory p = _play(alice, address(vault), 0, 100e6, 1);
        bytes memory sig = _sign(aliceKey, p);
        vm.expectRevert(PlayVault.MarketClosed.selector);
        router.submitPlay(p, sig);
    }

    /* ═════════════ 3. THE RAKE IS A SETTLEMENT TRANSFER ═════════════ */

    function test_Item3_RakeMovesVaultToTreasuryInsideSettle() public {
        _stakeThree();
        // Nothing prepaid, nothing deducted at intake, nothing parked with the operator.
        assertEq(usdc.balanceOf(treasury), 0);
        assertEq(usdc.balanceOf(operator), 0);
        assertEq(usdc.balanceOf(address(router)), 0);
        assertEq(usdc.balanceOf(address(vault)), 600e6);
        assertEq(vault.rakePaid(), 0);

        _resolve(0);
        assertEq(usdc.balanceOf(treasury), 0); // still nothing until settle runs

        uint256 rake = (600e6 * 188) / 10_000; // 1.88%
        vm.expectEmit(address(usdc));
        emit Transfer(address(vault), treasury, rake);
        vault.settle();

        assertEq(usdc.balanceOf(treasury), rake);
        assertEq(vault.rakePaid(), rake);
        assertEq(usdc.balanceOf(address(vault)), 600e6 - rake);
        assertEq(vault.RAKE_BPS(), 188);
    }

    event Transfer(address indexed from, address indexed to, uint256 value);

    function testFuzz_Item3_RakeIsExactlyOnePointEightEightPercent(uint64 winStake, uint64 loseStake) public {
        winStake = uint64(bound(winStake, 1, 1_000_000e6));
        loseStake = uint64(bound(loseStake, 0, 1_000_000e6));
        _fund(alice, winStake);
        _submit(aliceKey, _play(alice, address(vault), 0, winStake, 1));
        if (loseStake > 0) {
            _fund(bob, loseStake);
            _submit(bobKey, _play(bob, address(vault), 1, loseStake, 1));
        }
        uint256 pot = uint256(winStake) + loseStake;
        _resolve(0);
        vault.settle();
        uint256 rake = (pot * 188) / 10_000;
        assertEq(usdc.balanceOf(treasury), rake);
        uint256 paid = vault.claim(alice);
        assertEq(paid + rake + usdc.balanceOf(address(vault)), pot);
    }

    /* ═════════════ 4. TOKEN ROLES ARE SEPARATE ═════════════ */

    function test_Item4_UsdcIsTheOnlyStakeCurrency() public {
        assertEq(address(router.usdc()), address(usdc));
        assertEq(address(vault.stakeToken()), address(usdc));
        // $MADx (18 decimals) cannot be wired in as the stake token.
        vm.expectRevert(PlayRouter.StakeTokenMustBeUsdc.selector);
        new PlayRouter(address(madx), address(oracle), treasury, operator, MIN_LIVENESS);
    }

    function test_Item4_MadxHolderWithoutUsdcCannotStakeMadx() public {
        uint256 daveKey = 0xDA7E;
        address dave = vm.addr(daveKey);
        madx.mint(dave, 1_000_000 ether);
        vm.startPrank(dave);
        madx.approve(address(router), type(uint256).max);
        madx.approve(address(vault), type(uint256).max);
        vm.stopPrank();

        PlayTypes.Play memory p = _play(dave, address(vault), 0, 100e6, 1);
        bytes memory sig = _sign(daveKey, p);
        vm.expectRevert(); // USDC transferFrom fails: dave has no USDC allowance/balance
        router.submitPlay(p, sig);

        assertEq(madx.balanceOf(dave), 1_000_000 ether);
        assertEq(madx.balanceOf(address(vault)), 0);
        assertEq(madx.balanceOf(address(router)), 0);
    }

    function test_Item4_PlayNeedsNoMadx() public {
        assertEq(madx.balanceOf(alice), 0);
        _submit(aliceKey, _play(alice, address(vault), 0, 100e6, 1));
        assertEq(vault.stakeOf(alice, 0), 100e6);
        assertEq(madx.balanceOf(address(vault)), 0);
    }

    /* ═════════════ 5. WITHDRAWAL IS ALWAYS OPEN (on-chain half) ═════════════ */

    /// The embedded wallet moves anything it holds to any address its user picks,
    /// with no operator signature. The policy half is wallet-policy.test.ts.
    function test_Item5_EmbeddedWalletWithdrawsWithoutOperator() public {
        address anywhere = makeAddr("user-chosen cold wallet");
        uint256 held = usdc.balanceOf(address(carolWallet));
        vm.prank(vm.addr(carolKey));
        carolWallet.execute(address(usdc), 0, abi.encodeWithSignature("transfer(address,uint256)", anywhere, held));
        assertEq(usdc.balanceOf(anywhere), held);
        assertEq(usdc.balanceOf(address(carolWallet)), 0);
    }

    /* ═════════════ 6. IDEMPOTENCY AND REPLAY ═════════════ */

    function test_Item6_ResubmittedSignatureFailsAndChargesOnce() public {
        PlayTypes.Play memory p = _play(alice, address(vault), 0, 100e6, 42);
        bytes memory sig = _sign(aliceKey, p);
        uint256 before = usdc.balanceOf(alice);

        bytes32 id = router.submitPlay(p, sig);
        assertEq(id, _expectedDigest(p));
        assertTrue(router.nonceUsed(alice, 42));

        vm.expectRevert(PlayRouter.NonceAlreadyUsed.selector);
        router.submitPlay(p, sig);

        // A different relayer resubmitting changes nothing either.
        vm.expectRevert(PlayRouter.NonceAlreadyUsed.selector);
        vm.prank(makeAddr("other relayer"));
        router.submitPlay(p, sig);

        assertEq(usdc.balanceOf(alice), before - 100e6);
        assertEq(vault.totalStaked(), 100e6);
        assertEq(vault.stakeOf(alice, 0), 100e6);
    }

    function test_Item6_EmbeddedWalletReplayAlsoFails() public {
        PlayTypes.Play memory p = _play(address(carolWallet), address(vault), 1, 50e6, 7);
        bytes memory sig = _sign(carolKey, p);
        router.submitPlay(p, sig);
        vm.expectRevert(PlayRouter.NonceAlreadyUsed.selector);
        router.submitPlay(p, sig);
        assertEq(vault.playerTotal(address(carolWallet)), 50e6);
    }

    function test_Item6_SameNonceNewOrderCannotBeConsumedTwice() public {
        _submit(aliceKey, _play(alice, address(vault), 0, 100e6, 9));
        PlayTypes.Play memory again = _play(alice, address(vault), 1, 5e6, 9); // new terms, same nonce
        bytes memory sig = _sign(aliceKey, again);
        vm.expectRevert(PlayRouter.NonceAlreadyUsed.selector);
        router.submitPlay(again, sig);
    }

    function test_Item6_SignatureIsBoundToItsMarketAndTerms() public {
        vm.prank(operator);
        address other = router.createMarket(keccak256("other question"), 2, close);
        PlayTypes.Play memory p = _play(alice, address(vault), 0, 100e6, 3);
        bytes memory sig = _sign(aliceKey, p);
        p.market = other; // same signature, moved to another market
        vm.expectRevert(PlayRouter.BadSignature.selector);
        router.submitPlay(p, sig);
        p.market = address(vault);
        p.stake = 1_000e6; // same signature, larger stake
        vm.expectRevert(PlayRouter.BadSignature.selector);
        router.submitPlay(p, sig);
    }

    function test_Item6_ExpiredSignatureFails() public {
        PlayTypes.Play memory p = _play(alice, address(vault), 0, 100e6, 4);
        bytes memory sig = _sign(aliceKey, p);
        vm.warp(p.deadline + 1);
        vm.expectRevert(PlayRouter.Expired.selector);
        router.submitPlay(p, sig);
    }

    function test_Item6_SettleClaimAndRefundAreOneShot() public {
        _stakeThree();
        _resolve(0);
        vault.settle();
        vm.expectRevert(PlayVault.NotOpen.selector);
        vault.settle();
        vault.claim(alice);
        vm.expectRevert(PlayVault.AlreadyPaid.selector);
        vault.claim(alice);
    }
}
