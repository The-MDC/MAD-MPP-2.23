// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title PlayTypes
 * @notice The ONE order format for a play. Every funding path (an EIP-1193
 *         injected wallet or the embedded wallet) signs exactly this EIP-712
 *         struct, under exactly one domain (PlayRouter's), and is submitted
 *         through exactly one call (PlayRouter.submitPlay). Nothing in the
 *         struct, the domain or the call says which wallet produced the
 *         signature, so nothing downstream can branch on it.
 *
 *         The TypeScript mirror is verify/lib/plays/play-order.ts
 *         (PLAY_EIP712_TYPES). Field order and types must match byte for byte.
 */
library PlayTypes {
    struct Play {
        address player; // whose USDC is staked and who owns the position
        address market; // the PlayVault for this market (also binds the signature to it)
        uint8 outcome; // outcome index, 0 .. outcomeCount-1
        uint256 stake; // USDC base units (6 decimals)
        uint256 nonce; // per-player, single use, any value (not sequential)
        uint256 deadline; // unix seconds; the signature is dead after this
    }

    bytes32 internal constant PLAY_TYPEHASH = keccak256(
        "Play(address player,address market,uint8 outcome,uint256 stake,uint256 nonce,uint256 deadline)"
    );

    function hash(Play calldata p) internal pure returns (bytes32) {
        return keccak256(abi.encode(PLAY_TYPEHASH, p.player, p.market, p.outcome, p.stake, p.nonce, p.deadline));
    }
}
