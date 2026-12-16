/**
 * The P2P market: head-to-head challenges between two profiles on one market's outcome (sql/0031). Server only.
 *
 * P2P is an extension of Market+ and its own feature: Market+ is the one venue for every digital asset; P2P is the
 * person-to-person corner of it. Stakes are beta points (no cash value; not $MADx, decided 2026-12-15) and move only through the one ledger
 * (lib/madx-web2.ts):
 *   create  -> the maker's stake is escrowed (escrowWithin)
 *   accept  -> the taker's equal stake is escrowed; within 48 hours of creation
 *   cancel  -> an open offer's maker gets the stake back (releaseWithin)
 *   expire  -> an open offer past 48 hours is refunded the same way
 *   settle  -> the winner gets both stakes less the platform's 1.88% rake on the pot; a void refunds both in full
 * Every step holds the offer row FOR UPDATE, so no stake is escrowed or released twice.
 *
 * Create and accept also hold the market row FOR SHARE and refuse a market that is not open or is past its close
 * (`marketGate`), the same test the book uses for a fill (lib/market-book.ts). Before this, an offer could be accepted
 * after the market had closed or settled, when the result was already known (the late-accept gap). A market with no
 * close time stays open to both, exactly as it does for the book: setting closes_at on every market closes that gap too.
 */
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { escrowWithin, releaseWithin } from "@/lib/madx-web2";
import { P2P_ACCEPT_WINDOW_H, p2pOfferProblem, p2pSettlement, type P2PProblem } from "@/lib/gambits/economy";

export interface Offer {
  id: string;
  maker: string;
  taker: string | null;
  acceptedBy: string | null;
  marketId: string;
  makerSide: string;
  stake: number;
  status: "open" | "accepted" | "settled" | "refunded" | "expired" | "cancelled";
  expiresAt: string;
  winner: string | null;
  rake: number;
  createdAt: string;
}

function mapOffer(r: Record<string, unknown>): Offer {
  return {
    id: String(r.id),
    maker: String(r.maker),
    taker: (r.taker as string | null) ?? null,
    acceptedBy: (r.accepted_by as string | null) ?? null,
    marketId: String(r.market_id),
    makerSide: String(r.maker_side),
    stake: Number(r.stake),
    status: r.status as Offer["status"],
    expiresAt: new Date(r.expires_at as string).toISOString(),
    winner: (r.winner as string | null) ?? null,
    rake: Number(r.rake ?? 0),
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

async function tx<T>(pool: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** A side label in canonical form: trimmed, inner spaces collapsed, upper case. */
export function canonicalSide(side: string): string {
  return side.trim().replace(/\s+/g, " ").toUpperCase();
}

class Refusal extends Error {
  constructor(public readonly reason: string) {
    super(reason);
  }
}

/**
 * The market check shared by create and accept: refuse an unknown market, and one that is not open or is past its
 * close. FOR SHARE makes a settlement in flight finish first, so no stake lands after the market's result.
 */
export async function marketGate(c: PoolClient, marketId: string): Promise<"ok" | "unknown-market" | "market-closed"> {
  const m = await c.query(
    `SELECT (status <> 'open' OR (closes_at IS NOT NULL AND closes_at <= now())) AS shut FROM markets WHERE id::text = $1 FOR SHARE`,
    [marketId],
  );
  if ((m.rowCount ?? 0) === 0) return "unknown-market";
  return (m.rows[0] as { shut: boolean }).shut ? "market-closed" : "ok";
}

export type OfferResult = { status: "ok"; offer: Offer } | { status: "refused"; reason: P2PProblem | string } | { status: "not-found" };

const run = async (pool: Pool, fn: (c: PoolClient) => Promise<Offer | null>): Promise<OfferResult> => {
  try {
    const offer = await tx(pool, fn);
    return offer ? { status: "ok", offer } : { status: "not-found" };
  } catch (e) {
    if (e instanceof Refusal) return { status: "refused", reason: e.reason };
    throw e;
  }
};

export async function createOffer(
  pool: Pool,
  i: { maker: string; taker: string | null; marketId: unknown; side: unknown; stake: unknown },
): Promise<OfferResult> {
  const maker = i.maker.toLowerCase();
  const problem = p2pOfferProblem({ maker, taker: i.taker, marketId: i.marketId, side: i.side, stake: i.stake });
  if (problem) return { status: "refused", reason: problem };
  const stake = Math.round(Number(i.stake) * 1e6) / 1e6;
  const taker = i.taker ? i.taker.toLowerCase() : null;
  return run(pool, async (c) => {
    const gate = await marketGate(c, String(i.marketId));
    if (gate !== "ok") throw new Refusal(gate);
    const id = randomUUID();
    if (!(await escrowWithin(c, maker, stake, `p2p escrow ${id} (maker)`))) throw new Refusal("insufficient-balance");
    const { rows } = await c.query(
      `INSERT INTO p2p_offers (id, maker, taker, market_id, maker_side, stake, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, now() + ($7 || ' hours')::interval) RETURNING *`,
      [id, maker, taker, String(i.marketId), String(i.side), stake, String(P2P_ACCEPT_WINDOW_H)],
    );
    return mapOffer(rows[0]);
  });
}

export async function acceptOffer(pool: Pool, offerId: string, takerIn: string): Promise<OfferResult> {
  const taker = takerIn.toLowerCase();
  return run(pool, async (c) => {
    const { rows } = await c.query(`SELECT * FROM p2p_offers WHERE id = $1 FOR UPDATE`, [offerId]);
    if (!rows[0]) return null;
    const o = mapOffer(rows[0]);
    if (o.status !== "open") throw new Refusal(`offer is ${o.status}`);
    if (new Date(o.expiresAt).getTime() <= Date.now()) throw new Refusal("offer expired");
    if (o.maker === taker) throw new Refusal("self-challenge");
    if (o.taker && o.taker !== taker) throw new Refusal("this challenge is addressed to someone else");
    const gate = await marketGate(c, o.marketId);
    if (gate !== "ok") throw new Refusal(gate);
    if (!(await escrowWithin(c, taker, o.stake, `p2p escrow ${o.id} (taker)`))) throw new Refusal("insufficient-balance");
    const upd = await c.query(
      `UPDATE p2p_offers SET status = 'accepted', accepted_by = $2, accepted_at = now() WHERE id = $1 RETURNING *`,
      [o.id, taker],
    );
    return mapOffer(upd.rows[0]);
  });
}

export async function cancelOffer(pool: Pool, offerId: string, makerIn: string): Promise<OfferResult> {
  const maker = makerIn.toLowerCase();
  return run(pool, async (c) => {
    const { rows } = await c.query(`SELECT * FROM p2p_offers WHERE id = $1 FOR UPDATE`, [offerId]);
    if (!rows[0]) return null;
    const o = mapOffer(rows[0]);
    if (o.maker !== maker) throw new Refusal("only the maker can cancel");
    if (o.status !== "open") throw new Refusal(`offer is ${o.status}`);
    await releaseWithin(c, o.maker, o.stake, `p2p refund ${o.id} (cancelled)`);
    const upd = await c.query(`UPDATE p2p_offers SET status = 'cancelled', closed_at = now() WHERE id = $1 RETURNING *`, [o.id]);
    return mapOffer(upd.rows[0]);
  });
}

/** Refund every open offer past its 48 hours. Returns how many. */
export async function expireOffers(pool: Pool): Promise<number> {
  const { rows } = await pool.query(`SELECT id FROM p2p_offers WHERE status = 'open' AND expires_at <= now() LIMIT 500`);
  let n = 0;
  for (const { id } of rows) {
    await tx(pool, async (c) => {
      const r = await c.query(`SELECT * FROM p2p_offers WHERE id = $1 FOR UPDATE`, [id]);
      const o = r.rows[0] ? mapOffer(r.rows[0]) : null;
      if (!o || o.status !== "open" || new Date(o.expiresAt).getTime() > Date.now()) return;
      await releaseWithin(c, o.maker, o.stake, `p2p refund ${o.id} (expired)`);
      await c.query(`UPDATE p2p_offers SET status = 'expired', closed_at = now() WHERE id = $1`, [o.id]);
      n++;
    });
  }
  return n;
}

/**
 * Settle an accepted challenge on the market's resolved outcome, or void it. The rake is recorded on the offer;
 * moving it into a treasury account waits on the treasury ledger account (MASTER CF1).
 */
export async function settleOffer(pool: Pool, offerId: string, outcome: { winningSide: string } | "void"): Promise<OfferResult> {
  return run(pool, async (c) => {
    const { rows } = await c.query(`SELECT * FROM p2p_offers WHERE id = $1 FOR UPDATE`, [offerId]);
    if (!rows[0]) return null;
    const o = mapOffer(rows[0]);
    if (o.status !== "accepted" || !o.acceptedBy) throw new Refusal(`offer is ${o.status}`);
    if (outcome === "void") {
      await releaseWithin(c, o.maker, o.stake, `p2p refund ${o.id} (void)`);
      await releaseWithin(c, o.acceptedBy, o.stake, `p2p refund ${o.id} (void)`);
      const upd = await c.query(`UPDATE p2p_offers SET status = 'refunded', closed_at = now() WHERE id = $1 RETURNING *`, [o.id]);
      return mapOffer(upd.rows[0]);
    }
    // Compare sides in canonical form ("yes" and "YES " are the same side), and refuse a winning side the
    // market does not have: before this, any typo paid the taker.
    const winningSide = canonicalSide(outcome.winningSide);
    if (!winningSide) throw new Refusal("bad-side");
    // Red-team RT-6 (2026-12-16): a payout must agree with the market's own recorded result. Before this an operator
    // could settle a challenge before its market resolved, or on the side the market did not resolve to.
    const mk = await c.query(`SELECT status, outcome FROM markets WHERE id::text = $1 FOR SHARE`, [o.marketId]);
    const m = mk.rows[0] as { status?: string; outcome?: string | null } | undefined;
    if (!m || m.status !== "resolved") throw new Refusal("market-not-resolved");
    if (!m.outcome || canonicalSide(String(m.outcome)) !== winningSide) throw new Refusal("outcome-mismatch");
    const book = await c.query(`SELECT outcomes FROM market_book WHERE market_id = $1`, [o.marketId]);
    const outcomes: unknown = book.rows[0]?.outcomes;
    if (Array.isArray(outcomes) && outcomes.length > 0 && !outcomes.some((x) => canonicalSide(String(x)) === winningSide)) {
      throw new Refusal("unknown-outcome");
    }
    const winner = winningSide === canonicalSide(o.makerSide) ? o.maker : o.acceptedBy;
    const s = p2pSettlement(o.stake);
    await releaseWithin(c, winner, s.winnerPayout, `p2p payout ${o.id}: pot ${s.pot} less 1.88% rake ${s.rake}`);
    const upd = await c.query(
      `UPDATE p2p_offers SET status = 'settled', winner = $2, rake = $3, closed_at = now() WHERE id = $1 RETURNING *`,
      [o.id, winner, s.rake],
    );
    return mapOffer(upd.rows[0]);
  });
}

export async function myOffers(pool: Pool, wallet: string): Promise<Offer[]> {
  const w = wallet.toLowerCase();
  const { rows } = await pool.query(
    `SELECT * FROM p2p_offers WHERE maker = $1 OR taker = $1 OR accepted_by = $1 ORDER BY created_at DESC LIMIT 100`,
    [w],
  );
  return rows.map(mapOffer);
}

export async function openOffers(pool: Pool, limit = 50): Promise<Offer[]> {
  const { rows } = await pool.query(
    `SELECT * FROM p2p_offers WHERE status = 'open' AND taker IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT $1`,
    [Math.min(200, limit)],
  );
  return rows.map(mapOffer);
}
