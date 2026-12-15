/**
 * Embedded-wallet call policy.
 * ────────────────────────────────────────────────────────────────
 * The policy allowlists which TOKEN contracts and which DESTINATION contracts the
 * embedded wallet may call (approve the router, submit a play, claim). It does
 * NOT, and structurally cannot, restrict where a user sends what they hold:
 *
 *   Withdrawal is always open. A plain transfer of any asset the wallet holds —
 *   native ETH, any ERC-20, any ERC-721, any ERC-1155 — to any address the user
 *   supplies is allowed, without operator approval, whether or not the token is
 *   on the allowlist. `WalletPolicy` has no recipient field; `validateWalletPolicy`
 *   rejects a policy object that tries to add one.
 *
 * `allowed` answers "may the wallet make this call"; `sponsored` answers "does
 * the operator's gas sponsorship cover it". Only `sponsored` ever depends on the
 * allowlist for a withdrawal.
 *
 * TODO(Nick): gas for withdrawing a token that is NOT on the allowlist — (a) the
 * user pays gas (as implemented: allowed, not sponsored); or (b) sponsor every
 * withdrawal. Either way the withdrawal is never blocked.
 *
 * TODO(Nick): where this policy is enforced depends on the embedded wallet
 * provider — (a) thirdweb in-app wallet: Engine/paymaster rules for sponsored
 * calls, user can export the key for an unsponsored exit; or (b) Alchemy Account
 * Kit: Gas Manager policy for sponsorship plus a session-key permission set. In
 * both, the provider must not hold a key or setting that can freeze the account;
 * confirm that in the provider's terms before launch.
 */
import { decodeFunctionData, encodeFunctionData, getAddress, type Address, type Hex } from "viem";

export interface WalletPolicy {
  /** Token contracts the wallet may call beyond plain withdrawals (e.g. USDC.approve). */
  tokenAllowlist: readonly Address[];
  /** Destination contracts the wallet may call (e.g. PlayRouter, PlayVaults). */
  destinationAllowlist: readonly Address[];
}

export interface WalletCall {
  to: Address;
  value: bigint;
  data: Hex;
}

export interface PolicyDecision {
  allowed: boolean;
  sponsored: boolean;
  reason: string;
}

const ALLOWED_POLICY_KEYS = new Set(["tokenAllowlist", "destinationAllowlist"]);

/** Throws if a policy tries to carry anything that could gate recipients. */
export function validateWalletPolicy(policy: WalletPolicy): WalletPolicy {
  for (const key of Object.keys(policy)) {
    if (!ALLOWED_POLICY_KEYS.has(key)) {
      throw new Error(`wallet policy may not carry "${key}": withdrawal to a user address is never restricted`);
    }
  }
  return {
    tokenAllowlist: policy.tokenAllowlist.map((a) => getAddress(a)),
    destinationAllowlist: policy.destinationAllowlist.map((a) => getAddress(a)),
  };
}

/** Every standard "send what I hold to an address" call. */
const TRANSFER_ABI = [
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    // ERC-20 transferFrom and ERC-721 transferFrom share this selector.
    type: "function",
    name: "transferFrom",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "amountOrId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "safeTransferFrom",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "id", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "safeTransferFrom",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "id", type: "uint256" },
      { name: "data", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "safeTransferFrom",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "id", type: "uint256" },
      { name: "amount", type: "uint256" },
      { name: "data", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "safeBatchTransferFrom",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "ids", type: "uint256[]" },
      { name: "amounts", type: "uint256[]" },
      { name: "data", type: "bytes" },
    ],
    outputs: [],
  },
] as const;

function isWithdrawal(holder: Address, call: WalletCall): boolean {
  // Native ETH to any address: an empty-calldata value transfer.
  if (call.data === "0x" || call.data.length === 2) return true;
  let functionName: string;
  let args: readonly unknown[];
  try {
    const decoded = decodeFunctionData({ abi: TRANSFER_ABI, data: call.data });
    functionName = decoded.functionName;
    args = (decoded.args ?? []) as readonly unknown[];
  } catch {
    return false;
  }
  if (functionName === "transfer") return true; // sends the wallet's own balance
  // The *From variants are a withdrawal only when the wallet moves its own asset.
  const from = args[0];
  return typeof from === "string" && getAddress(from) === getAddress(holder);
}

/**
 * Decide one call from the embedded wallet at `holder`. Pure: it never asks the
 * operator anything, so no operator decision can sit in the withdrawal path.
 */
export function evaluateWalletCall(policy: WalletPolicy, holder: Address, call: WalletCall): PolicyDecision {
  const p = validateWalletPolicy(policy);
  const to = getAddress(call.to);
  const onTokenList = p.tokenAllowlist.includes(to);
  const onDestinationList = p.destinationAllowlist.includes(to);

  if (isWithdrawal(holder, call)) {
    // Never restricted by recipient, by amount, or by the allowlist.
    const native = call.data === "0x" || call.data.length === 2;
    return {
      allowed: true,
      sponsored: native || onTokenList,
      reason: "withdrawal of a held asset to a user-supplied address is always allowed",
    };
  }

  if (call.value > 0n && !onDestinationList) {
    return { allowed: false, sponsored: false, reason: "value sent with calldata to a contract not on the allowlist" };
  }
  if (onTokenList || onDestinationList) {
    // Token approvals only to allowlisted spenders, so the wallet cannot be talked
    // into approving an unknown contract to pull its USDC.
    if (onTokenList && call.data.slice(0, 10).toLowerCase() === "0x095ea7b3") {
      const spender = getAddress(`0x${call.data.slice(34, 74)}`);
      if (!p.destinationAllowlist.includes(spender)) {
        return { allowed: false, sponsored: false, reason: "approve to a spender not on the destination allowlist" };
      }
    }
    return { allowed: true, sponsored: true, reason: "allowlisted contract" };
  }
  return { allowed: false, sponsored: false, reason: "contract not on the token or destination allowlist" };
}

/* ─────────────────────────── building a withdrawal ─────────────────────────── */

export type HeldAsset =
  | { kind: "native" }
  | { kind: "erc20"; token: Address }
  | { kind: "erc721"; token: Address; id: bigint }
  | { kind: "erc1155"; token: Address; id: bigint };

/**
 * The call that sends `amount` of `asset` from the wallet at `holder` to `to`.
 * Built entirely on the user's device; signed by the user's wallet; no operator
 * endpoint, approval or signature involved.
 */
export function buildWithdrawCall(holder: Address, asset: HeldAsset, to: Address, amount: bigint): WalletCall {
  const recipient = getAddress(to);
  const from = getAddress(holder);
  switch (asset.kind) {
    case "native":
      return { to: recipient, value: amount, data: "0x" };
    case "erc20":
      return {
        to: getAddress(asset.token),
        value: 0n,
        data: encodeFunctionData({ abi: TRANSFER_ABI, functionName: "transfer", args: [recipient, amount] }),
      };
    case "erc721":
      return {
        to: getAddress(asset.token),
        value: 0n,
        data: encodeFunctionData({ abi: TRANSFER_ABI, functionName: "safeTransferFrom", args: [from, recipient, asset.id] }),
      };
    case "erc1155":
      return {
        to: getAddress(asset.token),
        value: 0n,
        data: encodeFunctionData({
          abi: TRANSFER_ABI,
          functionName: "safeTransferFrom",
          args: [from, recipient, asset.id, amount, "0x"],
        }),
      };
  }
}
