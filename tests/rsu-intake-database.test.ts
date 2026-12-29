import { describe, expect, it } from "vitest";
import { intakeDatabaseConfig } from "@/lib/rsu-pilot/intake-database.mjs";
import { isRehearsalTarget } from "../scripts/check-rsu-survey-intake.mjs";

describe("survey intake database transport", () => {
  it.each(["", "?sslmode=disable", "?ssl=no-verify", "?sslmode=require&uselibpqcompat=true"])(
    "requires verified TLS for a remote connection %s", (query) => {
      const config = intakeDatabaseConfig(`postgresql://intake:p%40ss@db.example.invalid:6543/postgres${query}`, undefined);
      expect(config).toEqual({
        host: "db.example.invalid", port: 6543, user: "intake", password: "p@ss", database: "postgres",
        ssl: { rejectUnauthorized: true },
      });
    },
  );

  it("uses the configured CA and ignores driver options that could override the destination or TLS", () => {
    const config = intakeDatabaseConfig(
      "postgres://intake:secret@db.example.invalid/postgres?host=localhost&user=postgres&port=54322&sslrootcert=ignored",
      "test certificate\n",
    );
    expect(config).toMatchObject({
      host: "db.example.invalid", port: 5432, user: "intake", ssl: { rejectUnauthorized: true, ca: "test certificate" },
    });
    expect(config).not.toHaveProperty("connectionString");
  });

  it.each(["localhost", "127.0.0.1", "[::1]"])("supports an isolated loopback fixture at %s", (host) => {
    const url = `postgres://intake:secret@${host}:54322/postgres`;
    expect(intakeDatabaseConfig(url, undefined)?.ssl).toBe(false);
    expect(intakeDatabaseConfig(`${url}?sslmode=verify-full`, undefined)?.ssl).toEqual({ rejectUnauthorized: true });
  });

  it.each([undefined, "https://intake:secret@example.invalid/postgres", "postgres://localhost/postgres",
    "postgres://intake:secret@localhost:65536/postgres"])("rejects an incomplete or invalid database URL", (url) => {
    expect(intakeDatabaseConfig(url, undefined)).toBeNull();
  });
});

describe("Supabase rehearsal target verification", () => {
  const rehearsalRef = "abcdefghijklmnopqrst";
  const productionRef = "uvwxyzabcdefghijklmn";
  const apiUrl = `https://${rehearsalRef}.supabase.co`;
  const configFor = (authority: string) => intakeDatabaseConfig(`postgres://${authority}/postgres`, undefined);
  const target = { apiUrl, rehearsalRef, productionRef };

  it.each([
    `intake:fixture@db.${rehearsalRef}.supabase.co`,
    `intake.${rehearsalRef}:fixture@aws-0-eu-west-1.pooler.supabase.com:6543`,
  ])("accepts a scoped connection to the rehearsal project", (authority) => {
    expect(isRehearsalTarget({ ...target, config: configFor(authority) })).toBe(true);
  });

  it.each([
    `intake:fixture@db.${productionRef}.supabase.co`,
    `intake.${productionRef}:fixture@aws-0-eu-west-1.pooler.supabase.com`,
    `intake.${rehearsalRef}:fixture@aws-0-eu-west-1.pooler.supabase.com.example.invalid`,
    "intake:fixture@127.0.0.1:54322",
  ])("rejects a connection outside the rehearsal project", (authority) => {
    expect(isRehearsalTarget({ ...target, config: configFor(authority) })).toBe(false);
  });

  it("rejects mismatched API configuration or the production project as the rehearsal", () => {
    const config = configFor(`intake:fixture@db.${rehearsalRef}.supabase.co`);
    expect(isRehearsalTarget({ ...target, config, apiUrl: `https://${productionRef}.supabase.co` })).toBe(false);
    expect(isRehearsalTarget({ ...target, config, productionRef: rehearsalRef })).toBe(false);
  });
});
