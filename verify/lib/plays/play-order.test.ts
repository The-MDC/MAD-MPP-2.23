import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeFunctionData, getAddress, recoverTypedDataAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  PLAY_DOMAIN_NAME,
  PLAY_DOMAIN_VERSION,
  PLAY_EIP712_TYPES,
  PLAY_ROUTER_ABI,
  embeddedSigner,
  encodeSubmitPlay,
  injectedSigner,
  newPlayNonce,
  orderIdOf,
  playDomain,
  playTypedData,
  signPlay,
  verifySignedPlay,
  type Eip1193Provider,
  type PlaySignatureVerifier,
  type Play,
  type PlayTypedData,
} from "./play-order";

/**
 * Acceptance test for item 1 (one order interface, two funding paths), plus the
 * off-chain half of item 6 (an order id that is the same however it was signed).
 * The on-chain halves are contracts/test/plays/PlayAcceptance.t.sol.
 */

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

const account = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const ROUTER: Address = "0x00000000000000000000000000000000000a11ce";
const VAULT: Address = "0x000000000000000000000000000000000000b0b0";
const domain = playDomain(42161, ROUTER);

const play: Play = {
  player: account.address,
  market: VAULT,
  outcome: 1,
  stake: 25_000_000n, // 25 USDC
  nonce: 123456789n,
  deadline: 1_900_000_000n,
};

/** An injected EIP-1193 wallet, backed by the same key, speaking JSON-RPC. */
function mockInjectedProvider(): Eip1193Provider & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async request({ method, params }) {
      calls.push(method);
      if (method !== "eth_signTypedData_v4") throw new Error(`unexpected ${method}`);
      const [address, json] = params as [Address, string];
      expect(getAddress(address)).toBe(account.address);
      const td = JSON.parse(json) as {
        domain: { name: string; version: string; chainId: number; verifyingContract: Address };
        primaryType: "Play";
        message: Record<string, string | number>;
      };
      expect(td.primaryType).toBe("Play");
      return account.signTypedData({
        domain: td.domain,
        types: PLAY_EIP712_TYPES,
        primaryType: "Play",
        message: {
          player: td.message.player as Address,
          market: td.message.market as Address,
          outcome: Number(td.message.outcome),
          stake: BigInt(td.message.stake),
          nonce: BigInt(td.message.nonce),
          deadline: BigInt(td.message.deadline),
        },
      });
    },
  };
}

/** The embedded wallet, signing with its SDK (a viem account stands in for it). */
const embedded = embeddedSigner({
  address: account.address,
  signTypedData: (td: PlayTypedData): Promise<Hex> => account.signTypedData(td),
});

describe("item 1 — one order interface, two funding paths", () => {
  it("injected and embedded wallets produce the same signed order and the same call", async () => {
    const provider = mockInjectedProvider();
    const fromInjected = await signPlay(injectedSigner(provider, account.address), domain, play);
    const fromEmbedded = await signPlay(embedded, domain, play);

    expect(provider.calls).toEqual(["eth_signTypedData_v4"]);
    expect(fromInjected).toEqual(fromEmbedded);
    expect(encodeSubmitPlay(fromInjected)).toBe(encodeSubmitPlay(fromEmbedded));
    // Nothing downstream can learn the wallet kind: the order is play + signature only.
    expect(Object.keys(fromInjected).sort()).toEqual(["play", "signature"]);
    expect(Object.keys(fromInjected.play).sort()).toEqual(
      ["deadline", "market", "nonce", "outcome", "player", "stake"],
    );
  });

  it("both signatures recover to the player under the one domain", async () => {
    for (const signer of [injectedSigner(mockInjectedProvider(), account.address), embedded]) {
      const signed = await signPlay(signer, domain, play);
      const recovered = await recoverTypedDataAddress({ ...playTypedData(domain, play), signature: signed.signature });
      expect(recovered).toBe(account.address);
    }
  });

  it("encodes exactly one router call, submitPlay(play, signature)", async () => {
    const signed = await signPlay(embedded, domain, play);
    const decoded = decodeFunctionData({ abi: PLAY_ROUTER_ABI, data: encodeSubmitPlay(signed) });
    expect(decoded.functionName).toBe("submitPlay");
    const [decodedPlay, decodedSig] = decoded.args as readonly [Play, Hex];
    expect(decodedPlay).toEqual(play);
    expect(decodedSig).toBe(signed.signature);
  });

  it("the server-side check accepts either path's signature through one verifier", async () => {
    const verifier: PlaySignatureVerifier = {
      async verifyTypedData({ address, signature, ...typed }) {
        return (await recoverTypedDataAddress({ ...typed, signature })) === getAddress(address);
      },
    };
    const fromInjected = await signPlay(injectedSigner(mockInjectedProvider(), account.address), domain, play);
    const fromEmbedded = await signPlay(embedded, domain, play);
    expect(await verifySignedPlay(verifier, domain, fromInjected)).toBe(true);
    expect(await verifySignedPlay(verifier, domain, fromEmbedded)).toBe(true);
    const tampered = { ...fromEmbedded, play: { ...play, stake: play.stake + 1n } };
    expect(await verifySignedPlay(verifier, domain, tampered)).toBe(false);
  });

  it("refuses to sign another player's order", async () => {
    const other = { ...play, player: "0x000000000000000000000000000000000000dead" as Address };
    await expect(signPlay(embedded, domain, other)).rejects.toThrow(/its own player/);
  });

  it("matches the Solidity type string and domain byte for byte", () => {
    const typeString = `Play(${PLAY_EIP712_TYPES.Play.map((f) => `${f.type} ${f.name}`).join(",")})`;
    const playTypes = read("../../../contracts/src/plays/PlayTypes.sol");
    expect(playTypes).toContain(`"${typeString}"`);
    const router = read("../../../contracts/src/plays/PlayRouter.sol");
    expect(router).toContain(`EIP712("${PLAY_DOMAIN_NAME}", "${PLAY_DOMAIN_VERSION}")`);
  });
});

describe("item 6 — order ids and nonces", () => {
  it("the order id is the EIP-712 digest and changes with every field", () => {
    const id = orderIdOf(domain, play);
    expect(id).toMatch(/^0x[0-9a-f]{64}$/);
    expect(orderIdOf(domain, { ...play })).toBe(id);
    expect(orderIdOf(domain, { ...play, nonce: play.nonce + 1n })).not.toBe(id);
    expect(orderIdOf(domain, { ...play, stake: play.stake + 1n })).not.toBe(id);
    expect(orderIdOf(playDomain(42170, ROUTER), play)).not.toBe(id);
  });

  it("nonces are random 256-bit values that do not repeat", () => {
    const seen = new Set<bigint>();
    for (let i = 0; i < 1000; i++) seen.add(newPlayNonce());
    expect(seen.size).toBe(1000);
  });
});
