import assert from "node:assert/strict";
import test from "node:test";
import { experimentalDrafts as sdk } from "../packages/interaction-sdk/src/index.ts";

const scope: sdk.Scope = {
  scopeId: "turn-1", revision: "v1", providerId: "hmi",
  requiredIds: ["tag", "chart"], targetIds: ["chart"],
  permittedIds: new Set(["chart", "tag"]), sensitiveIds: new Set(), maxChars: 50000,
};
const rows: sdk.Candidate[] = scope.requiredIds.map(id => ({
  scopeId: scope.scopeId, revision: scope.revision, id, distance: 0,
  fragment: { source: "adapter", kind: "asset", providerId: "hmi", content: id },
}));
const host: sdk.Host = {
  signal: new AbortController().signal,
  plan: async () => [{ id: "chart", dependencies: [] }],
  draft: async () => "orange",
  validate: (_, value) => ({ kind: "accept", canonical: String(value) }),
};

test("required dependencies are visible but cannot be plan targets", async () => {
  const { envelope } = sdk.projectContext(scope, rows);
  assert.match(envelope, /"candidateId":"tag","required":true,"target":false/);
  await assert.rejects(sdk.propose(scope, rows, {
    ...host, plan: async () => [{ id: "tag", dependencies: [] }], draft: async () => assert.fail(),
  }), /invalid_node/);
  for (const targetIds of [[], ["unknown"]]) {
    assert.throws(() => sdk.projectContext({ ...scope, targetIds }, rows), /invalid_targets/);
  }
});

test("host token estimate is checked before planning and between repairs", async () => {
  let calls = 0;
  for (const measurement of [NaN, -1, 0, 99]) {
    await assert.rejects(sdk.propose(scope, rows, {
      ...host, plan: async () => { calls++; return []; },
      inputBudget: { limit: 10, measure: () => measurement },
    }), /input_budget/);
  }
  assert.equal(calls, 0);
  await assert.rejects(sdk.propose(scope, rows, {
    ...host, inputBudget: { limit: 10, measure: input => input.feedback ? 11 : 10 },
    draft: async () => { calls++; return "bad"; },
    validate: () => ({ kind: "repair", canonical: "bad", code: "format" }),
  }), /input_budget/);
  assert.equal(calls, 1);
});

test("dependency output counts toward the next draft input", async () => {
  const projected = { ...scope, targetIds: ["tag", "chart"] };
  const calls: string[] = [];
  await assert.rejects(sdk.propose(projected, rows, {
    ...host,
    inputBudget: { limit: 10, measure: input => 1 + input.inputs.join("").length },
    plan: async () => [{ id: "tag", dependencies: [] }, { id: "chart", dependencies: ["tag"] }],
    draft: async id => { calls.push(id); return "x".repeat(10); },
  }), /input_budget/);
  assert.deepEqual(calls, ["tag"]);
});

test("reject empty scope and malformed distances, and stop before a cancelled plan", async () => {
  assert.throws(() => sdk.projectContext({ ...scope, revision: "" }, rows), /missing_scope/);
  assert.throws(() => sdk.projectContext(scope, [{ ...rows[0], distance: -1 }]), /ambiguous/);
  await assert.rejects(sdk.propose(scope, rows, {
    ...host, signal: AbortSignal.abort(new Error("cancelled")), plan: async () => assert.fail(),
  }), /cancelled/);
  assert.equal((await sdk.propose(scope, rows, host)).get("chart"), "orange");
});
