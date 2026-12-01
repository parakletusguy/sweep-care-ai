import { describe, expect, it } from "vitest";
import { privateNoStoreJson } from "../src/lib/http/private-response";

describe("private JSON responses", () => {
  it("prevents check-in response bodies from being cached", async () => {
    const response = privateNoStoreJson({ success: true, score: 80 });
    expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    await expect(response.json()).resolves.toEqual({ success: true, score: 80 });
  });

  it("preserves response status while applying the private cache policy", () => {
    const response = privateNoStoreJson({ error: "invalid" }, { status: 400 });
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
