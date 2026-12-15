// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {PlayTypes} from "./PlayTypes.sol";
import {PlayVault} from "./PlayVault.sol";

/**
 * @title PlayRouter
 * @notice The single sign-and-submit path for a play, and the factory for the
 *         per-market PlayVaults.
 *
 *         One order interface, two funding paths:
 *           - An injected EIP-1193 wallet (an EOA) signs the Play with
 *             eth_signTypedData_v4 → ECDSA signature.
 *           - The embedded wallet signs the same Play → ECDSA if it is an EOA,
 *             or an ERC-1271 signature if it is a smart account.
 *         Both arrive at the same `submitPlay(play, signature)`. SignatureChecker
 *         accepts either form for the same `play.player`, and nothing after the
 *         signature check (nonce, transfer, vault, settlement) receives or stores
 *         anything that says which wallet signed.
 *
 *         TODO(Nick): embedded wallet provider — (a) thirdweb in-app wallet
 *         (an EOA by default: plain ECDSA, no extra work here), or (b) Alchemy
 *         Account Kit light/modular account (ERC-4337 smart account: ERC-1271,
 *         already accepted). If (b), accounts that are not yet deployed sign with
 *         ERC-6492 wrappers, which SignatureChecker does not unwrap; the account
 *         must be deployed before its first play, or an ERC-6492 validator added.
 *
 *         Replay: every Play carries a per-player nonce. `submitPlay` burns it
 *         before any transfer, so a resubmitted signature (or any second Play
 *         with the same player+nonce) reverts and nothing is charged twice. The
 *         order id is the EIP-712 digest (`orderIdOf`).
 *
 *         Custody: the router never holds stake. It moves USDC straight from the
 *         player to the market's vault, then records the position. It has no
 *         owner, no admin function and no way to call a vault except
 *         `recordPlay`, which can only add value.
 *
 *         TODO(Nick): chain for the vaults — (a) Arbitrum One 42161, where
 *         lib/chain.ts already puts VAULT_CHAIN_ID and native USDC lives; or
 *         (b) Arbitrum Nova 42170, where sign-in binds and memory says resolves
 *         run cheaper (USDC on Nova is bridged USDC.e, not native).
 */
contract PlayRouter is EIP712 {
    using SafeERC20 for IERC20;

    IERC20 public immutable usdc;
    address public immutable oracle;
    address public immutable treasury;
    /// @notice Who may list a market. address(0) = anyone.
    /// TODO(Nick): market listing — (a) curated: deploy with the operator address
    /// here; or (b) permissionless UGC: deploy with address(0). Listing never
    /// touches money either way; it only decides who opens a vault.
    address public immutable lister;
    uint64 public immutable minLiveness;

    mapping(address => mapping(uint256 => bool)) public nonceUsed;
    mapping(address => bool) public isMarket;
    mapping(bytes32 => address) public marketOfQuestion;
    address[] public markets;

    event MarketCreated(address indexed market, bytes32 indexed questionId, uint8 outcomeCount, uint64 closeTime);
    event PlaySubmitted(
        bytes32 indexed orderId,
        address indexed player,
        address indexed market,
        uint8 outcome,
        uint256 stake,
        uint256 nonce
    );

    error BadConfig();
    error StakeTokenMustBeUsdc();
    error NotLister();
    error QuestionTaken();
    error UnknownMarket();
    error Expired();
    error ZeroStake();
    error NonceAlreadyUsed();
    error BadSignature();

    constructor(address usdc_, address oracle_, address treasury_, address lister_, uint64 minLiveness_)
        EIP712("MAD Gambit Plays", "1")
    {
        if (usdc_ == address(0) || oracle_ == address(0) || treasury_ == address(0)) revert BadConfig();
        // USDC is the only stake currency. USDC has 6 decimals; $MADx (MADDEX) has 18,
        // so wiring the governance token in as the stake token fails here, at deploy.
        if (IERC20Metadata(usdc_).decimals() != 6) revert StakeTokenMustBeUsdc();
        usdc = IERC20(usdc_);
        oracle = oracle_;
        treasury = treasury_;
        lister = lister_;
        minLiveness = minLiveness_;
    }

    /* ─────────────────────────── markets ─────────────────────────── */

    function createMarket(bytes32 questionId, uint8 outcomeCount, uint64 closeTime)
        external
        returns (address market)
    {
        if (lister != address(0) && msg.sender != lister) revert NotLister();
        if (marketOfQuestion[questionId] != address(0)) revert QuestionTaken();
        market = address(
            new PlayVault(address(usdc), oracle, treasury, questionId, outcomeCount, closeTime, minLiveness)
        );
        isMarket[market] = true;
        marketOfQuestion[questionId] = market;
        markets.push(market);
        emit MarketCreated(market, questionId, outcomeCount, closeTime);
    }

    function marketCount() external view returns (uint256) {
        return markets.length;
    }

    /* ─────────────────────────── the one order path ─────────────────────────── */

    /// @notice The EIP-712 digest of a Play — also its order id.
    function orderIdOf(PlayTypes.Play calldata play) public view returns (bytes32) {
        return _hashTypedDataV4(PlayTypes.hash(play));
    }

    /// @notice Submit a signed play. Anyone may relay it; only the player's
    ///         signature authorises it, and only the player's USDC is spent.
    function submitPlay(PlayTypes.Play calldata play, bytes calldata signature)
        external
        returns (bytes32 orderId)
    {
        if (!isMarket[play.market]) revert UnknownMarket();
        if (block.timestamp > play.deadline) revert Expired();
        if (play.stake == 0) revert ZeroStake();
        if (nonceUsed[play.player][play.nonce]) revert NonceAlreadyUsed();

        orderId = orderIdOf(play);
        if (!SignatureChecker.isValidSignatureNowCalldata(play.player, orderId, signature)) revert BadSignature();

        // Burn the nonce before any external call: a replay cannot charge twice,
        // and a reentrant resubmit sees it already spent.
        nonceUsed[play.player][play.nonce] = true;

        usdc.safeTransferFrom(play.player, play.market, play.stake);
        PlayVault(play.market).recordPlay(play.player, play.outcome, play.stake);

        emit PlaySubmitted(orderId, play.player, play.market, play.outcome, play.stake, play.nonce);
    }
}
