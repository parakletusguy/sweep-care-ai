import { describe, expect, it, vi } from "vitest";
import { caseErrorResponse } from "../src/app/api/cases/case-service";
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

  it("keeps unexpected care errors out of the response and application log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = caseErrorResponse({
        message: "Synthetic confidential text",
        details: "Synthetic record identifier",
      });
      expect(log.mock.calls).toEqual([["Professional workflow request failed."]]);
      expect(response.status).toBe(500);
      expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      await expect(response.json()).resolves.toEqual({
        error: "The secure care workflow is unavailable right now. Please try again later.",
      });
    } finally {
      log.mockRestore();
    }
  });
});
