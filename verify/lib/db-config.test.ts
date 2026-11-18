import { describe, it, expect } from "vitest";
import { poolOptionsFromEnv } from "./db-config";

describe("poolOptionsFromEnv", () => {
  it("defaults to 5 connections and no statement timeout, so behaviour is unchanged until it is switched on", () => {
    const o = poolOptionsFromEnv({});
    expect(o.max).toBe(5);
    expect(o.idleTimeoutMillis).toBe(30_000);
    expect(o.connectionTimeoutMillis).toBe(10_000);
    expect("statement_timeout" in o).toBe(false);
  });

  it("clamps the pool between 1 and 20", () => {
    expect(poolOptionsFromEnv({ DB_POOL_MAX: "500" }).max).toBe(20);
    expect(poolOptionsFromEnv({ DB_POOL_MAX: "-3" }).max).toBe(1);
    expect(poolOptionsFromEnv({ DB_POOL_MAX: "abc" }).max).toBe(5);
  });

  it("turns on a statement timeout only for a positive number, floored and capped at 120 s", () => {
    expect(poolOptionsFromEnv({ DB_STATEMENT_TIMEOUT_MS: "8000" }).statement_timeout).toBe(8000);
    expect(poolOptionsFromEnv({ DB_STATEMENT_TIMEOUT_MS: "8000.9" }).statement_timeout).toBe(8000);
    expect(poolOptionsFromEnv({ DB_STATEMENT_TIMEOUT_MS: "9999999" }).statement_timeout).toBe(120_000);
    for (const bad of ["0", "-5", "abc", ""]) expect("statement_timeout" in poolOptionsFromEnv({ DB_STATEMENT_TIMEOUT_MS: bad })).toBe(false);
  });
});
