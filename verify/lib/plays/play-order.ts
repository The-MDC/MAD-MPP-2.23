/**
 * The ONE order interface for a play.
 * ────────────────────────────────────────────────────────────────
 * Two funding paths, one order:
 *   - An injected EIP-1193 wallet (MetaMask, Rabby, …) signs via
 *     `eth_signTypedData_v4`          → `injectedSigner(provider, address)`
 *   - The embedded wallet signs the same typed data with its own SDK
 *                                      → `embeddedSigner(wallet)`
 * Both adapters return the same opaque `PlaySigner`. `signPlay` turns a Play into
 * a `SignedPlay` — `{ play, signature }` and nothing else — and `encodeSubmitPlay`
 * turns that into the one call, `PlayRouter.submitPlay(play, signature)`.
 *
 * Nothing after `signPlay` (the order book, the engine, the relayer, the router,
 * the vault, settlement) receives a wallet kind, so nothing downstream can branch
 * on it. Do not add one. Do not add a second order format.
 *
 * Solidity mirror: contracts/src/plays/PlayTypes.sol + PlayRouter.sol. The type
 * string and the domain are checked against those files by play-order.test.ts.
 *
 * Idempotency: the order id is the EIP-712 digest (`orderIdOf`). Every play has a
 * random single-use nonce (`newPlayNonce`); the router burns it on submit, so a
 * resubmitted signature reverts on-chain and is never charged twice. Any
 * off-chain store of submitted plays should key on `orderIdOf`, unique.
 */
import {
  encodeFunctionData,
  getAddress,
  hashTypedData,
  isHex,
  type Address,
  type Hex,
} from "viem";

export const PLAY_DOMAIN_NAME = "MAD Gambit Plays";
export const PLAY_DOMAIN_VERSION = "1";
export const PLAY_PRIMARY_TYPE = "Play" as const;

/** Mirrors PlayTypes.PLAY_TYPEHASH field-for-field. Do not reorder. */
export const PLAY_EIP712_TYPES = {
  Play: [
    { name: "player", type: "address" },
    { name: "market", type: "address" },
    { name: "outcome", type: "uint8" },
    { name: "stake", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export interface Play {
  /** Whose USDC is staked and who owns the position. */
  player: Address;
  /** The market's PlayVault address. */
  market: Address;
  /** Outcome index, 0 .. outcomeCount-1. */
  outcome: number;
  /** USDC base units (6 decimals). USDC is the only stake currency. */
  stake: bigint;
  /** Random, single use. See newPlayNonce. */
  nonce: bigint;
  /** Unix seconds. */
  deadline: bigint;
}

/** What every downstream layer receives. Deliberately carries no wallet kind. */
export interface SignedPlay {
  play: Play;
  signature: Hex;
}

export interface PlayDomain {
  name: typeof PLAY_DOMAIN_NAME;
  version: typeof PLAY_DOMAIN_VERSION;
  chainId: number;
  verifyingContract: Address;
}

/**
 * TODO(Nick): chain for the vaults — (a) Arbitrum One 42161 (lib/chain.ts
 * VAULT_CHAIN_ID, native USDC), or (b) Arbitrum Nova 42170 (SIGN_IN_CHAIN_ID,
 * bridged USDC.e). Callers pass the chain id explicitly until that is decided.
 */
export function playDomain(chainId: number, router: Address): PlayDomain {
  return {
    name: PLAY_DOMAIN_NAME,
    version: PLAY_DOMAIN_VERSION,
    chainId,
    verifyingContract: getAddress(router),
  };
}

export function playTypedData(domain: PlayDomain, play: Play) {
  return {
    domain,
    types: PLAY_EIP712_TYPES,
    primaryType: PLAY_PRIMARY_TYPE,
    message: play,
  } as const;
}

export type PlayTypedData = ReturnType<typeof playTypedData>;

/** The order id: the EIP-712 digest the router signs over and emits. */
export function orderIdOf(domain: PlayDomain, play: Play): Hex {
  return hashTypedData(playTypedData(domain, play));
}

/** A random 256-bit nonce. Random, not sequential, so two devices never collide. */
export function newPlayNonce(): bigint {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n;
}

/* ───────────────────────── the two funding paths ───────────────────────── */

/** Opaque to everything downstream: an address and a way to sign a Play. */
export interface PlaySigner {
  readonly address: Address;
  signPlay(typedData: PlayTypedData): Promise<Hex>;
}

export interface Eip1193Provider {
  request(args: { method: string; params?: readonly unknown[] }): Promise<unknown>;
}

/** The eth_signTypedData_v4 JSON payload (uint256 values as decimal strings). */
export function serializePlayTypedData(typedData: PlayTypedData): string {
  return JSON.stringify(
    {
      domain: typedData.domain,
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "chainId", type: "uint256" },
          { name: "verifyingContract", type: "address" },
        ],
        ...typedData.types,
      },
      primaryType: typedData.primaryType,
      message: typedData.message,
    },
    (_key, value) => (typeof value === "bigint" ? value.toString() : value),
  );
}

/** Path 1: an injected EIP-1193 wallet. */
export function injectedSigner(provider: Eip1193Provider, address: Address): PlaySigner {
  const account = getAddress(address);
  return {
    address: account,
    async signPlay(typedData) {
      const signature = await provider.request({
        method: "eth_signTypedData_v4",
        params: [account, serializePlayTypedData(typedData)],
      });
      if (typeof signature !== "string" || !isHex(signature)) {
        throw new Error("injected wallet returned no signature");
      }
      return signature;
    },
  };
}

/**
 * The embedded wallet's signing surface. Any SDK that can sign EIP-712 typed data
 * fits: a viem account, a thirdweb in-app wallet account, an Alchemy smart-account
 * client (ERC-1271; PlayRouter accepts it unchanged).
 *
 * TODO(Nick): embedded wallet provider — (a) thirdweb in-app wallet, or
 * (b) Alchemy Account Kit smart account. Nothing in this file changes either way;
 * the adapter below is the only place that touches the SDK.
 */
export interface EmbeddedWallet {
  readonly address: Address;
  signTypedData(typedData: PlayTypedData): Promise<Hex>;
}

/** Path 2: the embedded wallet. */
export function embeddedSigner(wallet: EmbeddedWallet): PlaySigner {
  return {
    address: getAddress(wallet.address),
    signPlay: (typedData) => wallet.signTypedData(typedData),
  };
}

/* ───────────────────────── one sign, one submit ───────────────────────── */

export async function signPlay(signer: PlaySigner, domain: PlayDomain, play: Play): Promise<SignedPlay> {
  if (getAddress(play.player) !== getAddress(signer.address)) {
    throw new Error("a play can only be signed by its own player");
  }
  if (play.stake <= 0n) throw new Error("stake must be positive");
  if (!Number.isInteger(play.outcome) || play.outcome < 0 || play.outcome > 255) {
    throw new Error("outcome must be a uint8 index");
  }
  const signature = await signer.signPlay(playTypedData(domain, play));
  return { play, signature };
}

export const PLAY_ROUTER_ABI = [
  {
    type: "function",
    name: "submitPlay",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "play",
        type: "tuple",
        components: PLAY_EIP712_TYPES.Play,
      },
      { name: "signature", type: "bytes" },
    ],
    outputs: [{ name: "orderId", type: "bytes32" }],
  },
  {
    type: "function",
    name: "nonceUsed",
    stateMutability: "view",
    inputs: [
      { name: "player", type: "address" },
      { name: "nonce", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
] as const;

/** Calldata for the one call every play goes through, whoever signed it. */
export function encodeSubmitPlay(signed: SignedPlay): Hex {
  return encodeFunctionData({
    abi: PLAY_ROUTER_ABI,
    functionName: "submitPlay",
    args: [signed.play, signed.signature],
  });
}

/** The one capability the server needs to check a play's signature. */
export interface PlaySignatureVerifier {
  verifyTypedData(args: PlayTypedData & { address: Address; signature: Hex }): Promise<boolean>;
}

/**
 * Server-side check before a SignedPlay enters the book. Pass a viem
 * PublicClient (or a wrapper around one): its verifyTypedData accepts ECDSA (EOA)
 * and ERC-1271/ERC-6492 (smart account) signatures alike, so this check too is
 * blind to the wallet kind.
 */
export async function verifySignedPlay(
  verifier: PlaySignatureVerifier,
  domain: PlayDomain,
  signed: SignedPlay,
): Promise<boolean> {
  return verifier.verifyTypedData({
    ...playTypedData(domain, signed.play),
    address: signed.play.player,
    signature: signed.signature,
  });
}
