import { Client } from "pg";
import { describe, expect, it } from "vitest";
import { SUPABASE_ROOT_CAS, tlsFor } from "@/lib/db-tls";

const pooler = "postgresql://u:p@aws-0-us-east-1.pooler.supabase.com:6543/postgres";

/** What pg will actually use, after its own parsing of the connection string. */
const effectiveSsl = (url: string) =>
  (new Client(tlsFor(url, {})) as unknown as { connectionParameters: { ssl: { ca?: string } } }).connectionParameters.ssl;

describe("database TLS", () => {
  it("keeps the Supabase CA when the integration's URL carries sslmode=require", () => {
    expect(effectiveSsl(pooler + "?sslmode=require&supa=base-pooler.x").ca).toBe(SUPABASE_ROOT_CAS);
  });

  it("pins the CA on a Supabase URL that names no mode", () => {
    expect(tlsFor(pooler, {}).ssl).toEqual({ rejectUnauthorized: true, ca: SUPABASE_ROOT_CAS });
  });

  it("holds both production roots", () => {
    expect(SUPABASE_ROOT_CAS.match(/BEGIN CERTIFICATE/g)).toHaveLength(2);
  });

  it("does not hand the Supabase CA to a look-alike host", () => {
    const tls = tlsFor("postgresql://u:p@x.supabase.com.example.invalid/db?sslmode=require", {});
    expect(tls.ssl).toEqual({ rejectUnauthorized: true });
  });

  it("lets DATABASE_CA_CERT override, with literal \\n accepted", () => {
    expect(tlsFor(pooler, { DATABASE_CA_CERT: "A\\nB" }).ssl?.ca).toBe("A\nB");
  });

  it("leaves local and explicitly unverified URLs alone", () => {
    for (const url of ["postgresql://u:p@localhost:5432/db", "postgresql://u:p@localhost/db?sslmode=disable"]) {
      expect(tlsFor(url, {})).toEqual({ connectionString: url });
    }
  });
});
