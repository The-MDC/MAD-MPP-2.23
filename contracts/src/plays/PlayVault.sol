// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IPlayOracle} from "./IPlayOracle.sol";

/**
 * @title PlayVault
 * @notice Escrow for ONE market. Every USDC staked on this market sits in this
 *         contract, keyed to this market alone, until it leaves by one of exactly
 *         two routes:
 *
 *           1. Settlement — `settle()` pays the 1.88% rake to the treasury, then
 *              each winning position pulls its pro-rata share with `claim()`.
 *           2. Refund — if the market resolves to no valid outcome, `settle()`
 *              flips the vault to Refunding and each position pulls its full
 *              stake back with `refund()`. No rake is taken.
 *
 *         Custody guarantees, by construction (not by policy):
 *           - No owner, no admin, no roles. Nothing is `onlyOwner`.
 *           - Not upgradeable: no proxy, no delegatecall, no selfdestruct, no
 *             setter for any address. Every address it pays (stake token,
 *             treasury) and every address it trusts (router, oracle) is
 *             `immutable`, fixed at deployment.
 *           - No sweep, migrate, rescue or emergency-withdraw function. The only
 *             `safeTransfer` calls in this file are in settle (to the immutable
 *             treasury), claim (to the position owner) and refund (to the
 *             position owner).
 *           - The router can only ADD a position, and only with USDC that has
 *             already arrived in this contract (`recordPlay` checks the balance).
 *
 *         Rounding: pro-rata payouts round down, so up to (number of winning
 *         players - 1) base units of USDC can remain here after every claim.
 *         There is deliberately no function to collect that dust, because any
 *         such function would be a route for value to leave the vault.
 *
 *         Payout model: parimutuel (the winning side splits the pot minus rake,
 *         pro-rata to stake), matching the MADMarketFactory spec.
 *         TODO(Nick): payout model — (a) parimutuel pro-rata, as implemented here;
 *         or (b) LMSR share payouts priced by the engine (verify/lib/lmsr-book.ts),
 *         where the signed Play carries a share quote and the vault must also
 *         hold a maker subsidy. (b) changes the Play struct and this contract.
 *
 *         TODO(Nick): a question that is never resolved — (a) no timeout, as
 *         implemented: stake waits for the oracle. Anyone can assert, and an
 *         undisputed assertion settles permissionlessly after liveness, so only a
 *         dispute the resolver never rules on can stall a vault. Or (b) a
 *         permissionless full refund after closeTime + a fixed grace period. (b)
 *         is a third exit route, so it needs your sign-off against "exactly two".
 */
contract PlayVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant RAKE_BPS = 188; // 1.88% platform fee — canonical, never changes
    // TODO(Nick): creator share on creator-made markets (28.8%; 40% at 25K+ followers; 60% for a VIP seat or a
    // Triple 8 Golden Ticket, founder 2026-12-15) — (a) the
    // whole rake goes to the treasury here, as implemented, and the treasury pays
    // creators; or (b) settle() splits the rake, sending the creator's share to a
    // creator address fixed immutably when the vault is created.
    uint256 public constant BPS_DENOMINATOR = 10_000;

    enum State {
        Open, // taking plays until closeTime, then waiting for the oracle
        Settled, // rake paid; winners claim
        Refunding // no valid outcome; every position reclaims its full stake
    }

    IERC20 public immutable stakeToken; // USDC — the only stake currency
    IPlayOracle public immutable oracle;
    address public immutable router; // the only address that may record a play
    address public immutable treasury; // receives the rake, at settlement, from here
    bytes32 public immutable questionId; // the oracle question this market settles on
    uint8 public immutable outcomeCount;
    uint64 public immutable closeTime;
    uint64 public immutable minLiveness; // an undisputed assertion must have sat this long

    State public state;
    uint8 public winningOutcome; // meaningful once Settled
    uint256 public totalStaked;
    uint256 public rakePaid; // set once, at settlement
    uint256 public payoutPool; // totalStaked - rakePaid, fixed at settlement

    mapping(uint8 => uint256) public outcomePool;
    mapping(address => mapping(uint8 => uint256)) public stakeOf;
    mapping(address => uint256) public playerTotal;
    mapping(address => bool) public paidOut; // claimed or refunded

    event PlayRecorded(address indexed player, uint8 indexed outcome, uint256 stake);
    event Settled(uint8 indexed winningOutcome, uint256 rake, uint256 payoutPool);
    event RefundsOpened(int256 oracleOutcome, string reason);
    event Claimed(address indexed player, uint256 payout);
    event Refunded(address indexed player, uint256 amount);

    error NotRouter();
    error BadConfig();
    error MarketClosed();
    error BadOutcome();
    error ZeroStake();
    error StakeNotReceived();
    error OutcomeAlreadyAsserted();
    error TooEarly();
    error NotOpen();
    error NotResolved();
    error NotSettled();
    error NotRefunding();
    error AlreadyPaid();
    error NothingOwed();

    constructor(
        address stakeToken_,
        address oracle_,
        address treasury_,
        bytes32 questionId_,
        uint8 outcomeCount_,
        uint64 closeTime_,
        uint64 minLiveness_
    ) {
        if (stakeToken_ == address(0) || oracle_ == address(0) || treasury_ == address(0)) revert BadConfig();
        if (outcomeCount_ < 2 || closeTime_ <= block.timestamp) revert BadConfig();
        stakeToken = IERC20(stakeToken_);
        oracle = IPlayOracle(oracle_);
        router = msg.sender;
        treasury = treasury_;
        questionId = questionId_;
        outcomeCount = outcomeCount_;
        closeTime = closeTime_;
        minLiveness = minLiveness_;
    }

    /* ───────────────────────────── intake ───────────────────────────── */

    /// @notice Record a position whose USDC the router has ALREADY moved into this
    ///         vault. Adds value; cannot remove any.
    function recordPlay(address player, uint8 outcome, uint256 stake) external {
        if (msg.sender != router) revert NotRouter();
        if (state != State.Open || block.timestamp >= closeTime) revert MarketClosed();
        if (outcome >= outcomeCount) revert BadOutcome();
        if (stake == 0) revert ZeroStake();
        // Once anyone has asserted this question, the answer may be known: take no
        // more money (the late-accept exploit the custody audit found in p2p-store).
        (,,,,,,, uint8 oracleStatus,,) = oracle.assertions(questionId);
        if (oracleStatus != 0) revert OutcomeAlreadyAsserted();
        // The stake must already be here. Positions can never outrun the money.
        if (stakeToken.balanceOf(address(this)) < totalStaked + stake) revert StakeNotReceived();

        totalStaked += stake;
        outcomePool[outcome] += stake;
        stakeOf[player][outcome] += stake;
        playerTotal[player] += stake;
        emit PlayRecorded(player, outcome, stake);
    }

    /* ─────────────────────────── settlement ─────────────────────────── */

    /// @notice Permissionless. Reads the oracle and either settles (paying the
    ///         rake to the treasury in this same call) or opens refunds.
    function settle() external nonReentrant {
        if (state != State.Open) revert NotOpen();
        if (block.timestamp < closeTime) revert TooEarly();

        (bool resolved, int256 outcome) = oracle.getResolvedOutcome(questionId);
        if (!resolved) revert NotResolved();
        (, address disputer,,,, uint64 assertedAt, uint64 liveness,,,) = oracle.assertions(questionId);

        // "No valid outcome" — each case refunds in full, no rake:
        if (outcome < 0 || outcome >= int256(uint256(outcomeCount))) {
            _openRefunds(outcome, "outcome outside this market");
            return;
        }
        if (assertedAt < closeTime) {
            _openRefunds(outcome, "asserted before close");
            return;
        }
        if (disputer == address(0) && liveness < minLiveness) {
            _openRefunds(outcome, "liveness below market minimum");
            return;
        }
        uint8 win = uint8(uint256(outcome));
        if (outcomePool[win] == 0) {
            _openRefunds(outcome, "no stake on the winning outcome");
            return;
        }

        uint256 rake = (totalStaked * RAKE_BPS) / BPS_DENOMINATOR;

        // Effects before the interaction.
        state = State.Settled;
        winningOutcome = win;
        rakePaid = rake;
        payoutPool = totalStaked - rake;
        emit Settled(win, rake, payoutPool);

        // The rake is a settlement transfer: vault -> treasury, now, from this vault.
        if (rake > 0) stakeToken.safeTransfer(treasury, rake);
    }

    function _openRefunds(int256 outcome, string memory reason) private {
        state = State.Refunding;
        emit RefundsOpened(outcome, reason);
    }

    /* ───────────────────────────── payouts ───────────────────────────── */

    function pendingPayout(address player) public view returns (uint256) {
        if (state != State.Settled || paidOut[player]) return 0;
        uint256 s = stakeOf[player][winningOutcome];
        if (s == 0) return 0;
        return (s * payoutPool) / outcomePool[winningOutcome];
    }

    /// @notice Pay a winning position. Anyone may trigger it; the money only ever
    ///         goes to `player`.
    function claim(address player) external nonReentrant returns (uint256 payout) {
        if (state != State.Settled) revert NotSettled();
        if (paidOut[player]) revert AlreadyPaid();
        payout = pendingPayout(player);
        if (payout == 0) revert NothingOwed();
        paidOut[player] = true;
        stakeToken.safeTransfer(player, payout);
        emit Claimed(player, payout);
    }

    /// @notice Return a position's full stake when the market has no valid outcome.
    ///         Anyone may trigger it; the money only ever goes to `player`.
    function refund(address player) external nonReentrant returns (uint256 amount) {
        if (state != State.Refunding) revert NotRefunding();
        if (paidOut[player]) revert AlreadyPaid();
        amount = playerTotal[player];
        if (amount == 0) revert NothingOwed();
        paidOut[player] = true;
        stakeToken.safeTransfer(player, amount);
        emit Refunded(player, amount);
    }
}
