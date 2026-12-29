import { describe, expect, it } from "vitest";
import { compareMigrationHistory } from "../scripts/check-rsu-rehearsal-migrations.mjs";

const first = "20261201120000";
const second = "20261202120000";
const third = "20261203120000";
const files = [`${third}_third.sql`, `${first}_first.sql`, `${second}_second.sql`];

describe("RSU rehearsal migration inventory", () => {
  it("distinguishes an empty target from a fully migrated target", () => {
    expect(compareMigrationHistory(files, [])).toMatchObject({ status: "pending", pending: [first, second, third] });
    expect(compareMigrationHistory(files, [first, second, third])).toMatchObject({ status: "current", pending: [] });
  });

  it("reports an ordinary pending suffix separately from history drift", () => {
    expect(compareMigrationHistory(files, [first])).toMatchObject({ status: "pending", pending: [second, third], outOfOrder: [] });
    expect(compareMigrationHistory(files, [first, third, "20261101120000"])).toMatchObject({
      status: "drift", pending: [second], outOfOrder: [third], unexpected: ["20261101120000"],
    });
  });

  it("rejects a malformed or ambiguous local inventory", () => {
    expect(() => compareMigrationHistory(["bad.sql"], [])).toThrow("Invalid local migration filename");
    expect(() => compareMigrationHistory([...files, `${first}_duplicate.sql`], [])).toThrow("duplicated");
  });
});
