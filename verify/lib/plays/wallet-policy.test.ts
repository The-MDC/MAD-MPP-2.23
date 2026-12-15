import { describe, expect, it } from "vitest";
import { encodeFunctionData, getAddress, parseAbi, type Address } from "viem";
import { buildWithdrawCall, evaluateWalletCall, validateWalletPolicy, type WalletPolicy } from "./wallet-policy";

/**
 * Acceptance test for item 5: withdrawal is always open. The allowlist governs
 * which contracts the embedded wallet may call; it never restricts sending a held
 * asset to an address the user supplies. The on-chain half (the wallet moves
 * funds with no operator involved) is in contracts/test/plays/PlayAcceptance.t.sol.
 */

const USDC: Address = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const ROUTER: Address = "0x00000000000000000000000000000000000a11ce";
const HOLDER: Address = "0x1111111111111111111111111111111111111111";
const AIRDROPPED: Address = "0x2222222222222222222222222222222222222222"; // not on any list
const CARDS_721: Address = "0x3333333333333333333333333333333333333333";
const CARDS_1155: Address = "0x4444444444444444444444444444444444444444";
const STRANGER: Address = "0x5555555555555555555555555555555555555555";

const policy: WalletPolicy = { tokenAllowlist: [USDC], destinationAllowlist: [ROUTER] };

function randomAddress(): Address {
  const bytes = new Uint8Array(20);
  globalThis.crypto.getRandomValues(bytes);
  return getAddress(`0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`);
}

describe("item 5 — withdrawal is always open", () => {
  it("any held asset goes to any user-supplied address, with no recipient check", () => {
    for (let i = 0; i < 250; i++) {
      const to = randomAddress();
      for (const call of [
        buildWithdrawCall(HOLDER, { kind: "native" }, to, 1n),
        buildWithdrawCall(HOLDER, { kind: "erc20", token: USDC }, to, 10n ** 12n),
        buildWithdrawCall(HOLDER, { kind: "erc20", token: AIRDROPPED }, to, 1n),
        buildWithdrawCall(HOLDER, { kind: "erc721", token: CARDS_721, id: 7n }, to, 1n),
        buildWithdrawCall(HOLDER, { kind: "erc1155", token: CARDS_1155, id: 7n }, to, 3n),
      ]) {
        expect(evaluateWalletCall(policy, HOLDER, call).allowed).toBe(true);
      }
    }
  });

  it("an allowlisted token's withdrawal is also gas-sponsored; others are allowed but user-paid", () => {
    const to = randomAddress();
    expect(evaluateWalletCall(policy, HOLDER, buildWithdrawCall(HOLDER, { kind: "erc20", token: USDC }, to, 5n)))
      .toMatchObject({ allowed: true, sponsored: true });
    expect(evaluateWalletCall(policy, HOLDER, buildWithdrawCall(HOLDER, { kind: "erc20", token: AIRDROPPED }, to, 5n)))
      .toMatchObject({ allowed: true, sponsored: false });
  });

  it("an empty allowlist still never blocks a withdrawal", () => {
    const empty: WalletPolicy = { tokenAllowlist: [], destinationAllowlist: [] };
    const call = buildWithdrawCall(HOLDER, { kind: "erc20", token: USDC }, randomAddress(), 1n);
    expect(evaluateWalletCall(empty, HOLDER, call).allowed).toBe(true);
  });

  it("a policy cannot be given a recipient restriction", () => {
    for (const key of ["recipientAllowlist", "blockedRecipients", "withdrawalApprover", "maxWithdrawal"]) {
      const bad = { ...policy, [key]: [STRANGER] } as unknown as WalletPolicy;
      expect(() => validateWalletPolicy(bad)).toThrow(/never restricted/);
      expect(() =>
        evaluateWalletCall(bad, HOLDER, buildWithdrawCall(HOLDER, { kind: "native" }, STRANGER, 1n)),
      ).toThrow();
    }
  });

  it("building a withdrawal is local and synchronous: no operator round trip", () => {
    const call = buildWithdrawCall(HOLDER, { kind: "erc20", token: USDC }, STRANGER, 1n);
    expect(call).not.toBeInstanceOf(Promise);
    expect(call.to).toBe(getAddress(USDC));
  });
});

describe("item 5 — the allowlist still governs every other call", () => {
  const erc20 = parseAbi(["function approve(address spender, uint256 amount) returns (bool)"]);

  it("allows approving the router and calling allowlisted destinations", () => {
    const approveRouter = encodeFunctionData({ abi: erc20, functionName: "approve", args: [ROUTER, 10n] });
    expect(evaluateWalletCall(policy, HOLDER, { to: USDC, value: 0n, data: approveRouter }).allowed).toBe(true);
    expect(evaluateWalletCall(policy, HOLDER, { to: ROUTER, value: 0n, data: "0x12345678" }).allowed).toBe(true);
  });

  it("blocks approving an unknown spender and calling unknown contracts", () => {
    const approveStranger = encodeFunctionData({ abi: erc20, functionName: "approve", args: [STRANGER, 10n] });
    expect(evaluateWalletCall(policy, HOLDER, { to: USDC, value: 0n, data: approveStranger }).allowed).toBe(false);
    expect(evaluateWalletCall(policy, HOLDER, { to: STRANGER, value: 0n, data: "0x12345678" }).allowed).toBe(false);
    expect(evaluateWalletCall(policy, HOLDER, { to: STRANGER, value: 1n, data: "0x12345678" }).allowed).toBe(false);
  });

  it("moving someone else's asset is not a withdrawal", () => {
    const pull = encodeFunctionData({
      abi: parseAbi(["function transferFrom(address from, address to, uint256 amount)"]),
      functionName: "transferFrom",
      args: [STRANGER, HOLDER, 1n],
    });
    expect(evaluateWalletCall(policy, HOLDER, { to: AIRDROPPED, value: 0n, data: pull }).allowed).toBe(false);
  });
});
