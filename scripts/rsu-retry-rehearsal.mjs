import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const schema = "sweep_rsu_retry_rehearsal";
const acceptSignature = `${schema}.accept_submission(uuid,text,text,bytea,bytea,jsonb)`;

function attempt(campaignId, locatorByte = 1) {
  return {
    campaignId,
    noticeVersion: "notice-2",
    questionnaireVersion: "questionnaire-3",
    locator: Buffer.alloc(32, locatorByte),
    comparison: Buffer.alloc(32, 11),
    answers: [{ itemCode: "fixture", response: { status: "answered", optionCodes: ["first"] } }],
  };
}

async function submit(connection, input) {
  const { rows } = await connection.query(
    `select ${schema}.accept_submission($1,$2,$3,$4,$5,$6) as outcome`,
    [input.campaignId, input.noticeVersion, input.questionnaireVersion, input.locator,
      input.comparison, JSON.stringify(input.answers)],
  );
  return rows[0].outcome;
}

async function commitAfterBlocking(leader, follower, startOperation) {
  const { rows: [blocking] } = await leader.query("select pg_backend_pid() as pid");
  const { rows: [waiting] } = await follower.query("select pg_backend_pid() as pid");
  const pending = startOperation();
  // A failing assertion also releases the leader's lock and settles the waiter.
  void pending.catch(() => {});
  try {
    const limit = performance.now() + 4000;
    while (performance.now() < limit) {
      const { rows: [row] } = await leader.query(
        "select $1::int = any(pg_blocking_pids($2::int)) as blocked",
        [blocking.pid, waiting.pid],
      );
      if (row.blocked) {
        await leader.query("commit");
        return await pending;
      }
      await delay(25);
    }
    assert.fail("The second connection did not wait on the first transaction.");
  } catch (error) {
    await leader.query("rollback");
    await pending.catch(() => {});
    throw error;
  }
}

async function counts(connection, campaign) {
  const { rows: [row] } = await connection.query(`select
    (select count(*)::int from ${schema}.answers where campaign_id = $1) as answers,
    (select count(*)::int from ${schema}.receipts where campaign_id = $1) as receipts`, [campaign]);
  return row;
}

export async function rehearseRsuRetries(connectionString, verifyIntake) {
  const target = new URL(connectionString);
  if (target.protocol !== "postgresql:" || !["127.0.0.1", "localhost"].includes(target.hostname) ||
      target.port !== "54322" || target.search) {
    throw new Error("The retry rehearsal requires the isolated local Supabase database.");
  }

  const settings = { connectionString, connectionTimeoutMillis: 5000, statement_timeout: 10000, lock_timeout: 7000 };
  const first = new pg.Client(settings);
  const second = new pg.Client(settings);
  let installed = false;
  await first.connect();
  try {
    await second.connect();
    await second.query("set default_transaction_isolation = 'read committed'");
    await first.query(readFileSync("supabase/tests/rsu_retry_rehearsal.sql", "utf8"));
    installed = true;

    const primary = randomUUID();
    const other = randomUUID();
    const closing = randomUUID();
    const tenant = randomUUID();
    const otherTenant = randomUUID();
    await first.query(`insert into ${schema}.campaigns values
      ($1, $4, true, 'notice-2', 'questionnaire-3'),
      ($2, $5, true, 'notice-2', 'questionnaire-3'),
      ($3, $4, true, 'notice-2', 'questionnaire-3')`, [primary, other, closing, tenant, otherTenant]);

    const original = attempt(primary);
    await first.query("begin isolation level read committed");
    assert.equal(await submit(first, original), "accepted");
    const replay = await commitAfterBlocking(first, second, () => submit(second, original));
    assert.equal(replay, "replayed");
    assert.deepEqual(await counts(first, primary), { answers: 1, receipts: 1 });

    assert.equal(await submit(second, {
      ...original,
      comparison: Buffer.alloc(32, 12),
      answers: [{ itemCode: "fixture", response: { status: "answered", optionCodes: ["changed"] } }],
    }), "attempt_conflict");
    const saved = await first.query(`select tenant_id, payload from ${schema}.answers where campaign_id = $1`, [primary]);
    assert.deepEqual(saved.rows, [{ tenant_id: tenant, payload: original.answers }]);

    const otherAttempt = attempt(other);
    await assert.rejects(submit(first, { ...otherAttempt, answers: { invalid: true } }), { code: "23514" });
    assert.deepEqual(await counts(first, other), { answers: 0, receipts: 0 });
    assert.equal(await submit(first, { ...otherAttempt, noticeVersion: "stale" }), "version_mismatch");
    assert.deepEqual(await counts(first, other), { answers: 0, receipts: 0 });
    assert.equal(await submit(first, otherAttempt), "accepted");
    assert.deepEqual(await counts(first, other), { answers: 1, receipts: 1 });

    await first.query("begin isolation level read committed");
    await first.query(`update ${schema}.campaigns set accepts_submissions = false where id = $1`, [closing]);
    const afterClosure = await commitAfterBlocking(first, second, () => submit(second, attempt(closing)));
    assert.equal(afterClosure, "campaign_unavailable");
    assert.deepEqual(await counts(first, closing), { answers: 0, receipts: 0 });

    const permissions = await first.query(`select role_name,
      has_schema_privilege(role_name::name, '${schema}', 'USAGE') as schema_access,
      has_table_privilege(role_name::name, '${schema}.answers', 'SELECT') as answer_read,
      has_table_privilege(role_name::name, '${schema}.receipts', 'SELECT') as receipt_read,
      has_function_privilege(role_name::name, '${acceptSignature}', 'EXECUTE') as intake_execute
      from unnest(array['anon', 'authenticated']) as test_roles(role_name)
      order by role_name`);
    assert.deepEqual(permissions.rows, ["anon", "authenticated"].map((role_name) => ({
      role_name, schema_access: false, answer_read: false, receipt_read: false, intake_execute: false,
    })));
    await verifyIntake(first, second);
  } finally {
    try {
      await first.query("rollback");
      if (installed) {
        await first.query(`drop function ${acceptSignature};
          drop table ${schema}.answers, ${schema}.receipts, ${schema}.campaigns;
          drop schema ${schema}`);
      }
    } finally {
      await Promise.all([first.end(), second.end()]);
    }
  }
}
