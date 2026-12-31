import assert from "node:assert/strict";
import test from "node:test";
import { projectContext, propose, type Candidate } from "../examples/agent-runtime/src/prototype.ts";

function sample(ids: string[]) {
  const rows: Candidate[] = ids.map(id => ({
    scopeId: "tenant/project/turn", revision: "v1", id, distance: 1,
    fragment: { source: "adapter", providerId: "host", kind: "variable", content: id },
  }));
  return {
    rows,
    scope: { providerId: "host", scopeId: "tenant/project/turn", revision: "v1",
      requiredIds: ids, permittedIds: new Set(ids), sensitiveIds: new Set<string>(), maxChars: 50000 },
  };
}

test("10k catalog: stable selection, exact envelope budget, stable IDs within one revision", () => {
  const { rows, scope } = sample(Array.from({ length: 10000 }, (_, i) => "tag-" + i));
  scope.requiredIds = ["tag-9999", "tag-7"];
  scope.maxChars = projectContext(scope, [rows[9999], rows[7]]).envelope.length;
  const projected = projectContext(scope, rows);
  assert.deepEqual(projected.ids, ["tag-7", "tag-9999"]);
  assert.deepEqual(projectContext(scope, rows.reverse()), projected);
  assert.throws(() => projectContext({ ...scope, maxChars: scope.maxChars - 1 }, rows), /insufficient/);
});

test("wrong scope, stale version, sensitive data and ambiguous IDs fail before planning", async () => {
  const { rows: [row], scope } = sample(["a"]);
  const secret = { ...row, fragment: { ...row.fragment, sensitive: true } };
  let calls = 0;
  for (const invalid of [[{ ...row, scopeId: "other" }], [{ ...row, revision: "v0" }],
    [{ ...row, fragment: { ...row.fragment, providerId: "other" } }], [secret], [row, row]]) {
    await assert.rejects(propose(scope, invalid, {
      signal: new AbortController().signal, plan: async () => { calls++; return []; },
      draft: async () => null, validate: () => ({ kind: "stop" }),
    }), /insufficient|ambiguous/);
  }
  assert.equal(calls, 0);
  assert.deepEqual(projectContext({ ...scope, sensitiveIds: new Set(["a"]) }, [secret]).ids, ["a"]);
});

test("plan orders dependencies and repairs only invalid draft", async () => {
  const { scope, rows } = sample(["a", "b"]);
  const history: string[] = [];
  const result = await propose(scope, rows, {
    signal: new AbortController().signal,
    plan: async () => [{ id: "b", dependencies: ["a"] }, { id: "a", dependencies: [] }],
    draft: async (id, _, inputs, error) => {
      history.push(id);
      if (id === "b") assert.deepEqual(inputs, ["orange"]);
      return id === "a" && !error ? "bad" : "orange";
    },
    validate: (_, value) => value === "bad" ? { kind: "repair", canonical: "bad", code: "format" }
      : { kind: "accept", canonical: "orange" },
  });
  assert.deepEqual(history, ["a", "a", "b"]);
  assert.equal(result.size, 2);
});

test("invalid dependency graphs and unauthorized targets invoke zero draft calls", async () => {
  const { scope, rows } = sample(["a", "b"]);
  for (const plan of [[{ id: "a", dependencies: ["a"] }], [{ id: "other", dependencies: [] }],
    [{ id: "a", dependencies: ["b"] }], []]) {
    await assert.rejects(propose(scope, rows, {
      signal: new AbortController().signal, plan: async () => plan,
      draft: async () => assert.fail(), validate: () => assert.fail(),
    }), /invalid_node|cycle_or_missing_dependency|plan_size/);
  }
});

test("repetition, cross-node repair budget, cancellation, model budget and hard stops", async () => {
  for (const reason of ["repeated_failure", "repair_budget", "requires_review", "call_budget", "cancelled"]) {
    const { scope, rows } = sample(Array.from({ length: reason === "call_budget" ? 15 : 3 }, (_, i) => String(i)));
    const controller = new AbortController();
    let calls = 0;
    await assert.rejects(propose(scope, rows, {
      signal: controller.signal,
      plan: async () => rows.map(row => ({ id: row.id, dependencies: [] })),
      draft: async (_, __, ___, error) => {
        calls++;
        if (reason === "cancelled") controller.abort(new Error("cancelled"));
        return error;
      },
      validate: (_, value) => {
        if (reason === "requires_review") return { kind: "stop" };
        if (reason !== "repeated_failure" && (value || (reason === "call_budget" && calls > 1))) {
          return { kind: "accept", canonical: "ok" };
        }
        return { kind: "repair", canonical: "bad", code: "layout" };
      },
    }), new RegExp(reason));
    assert.equal(calls, reason === "call_budget" ? 15 : reason === "repair_budget" ? 5 : reason === "repeated_failure" ? 2 : 1);
  }
});

test("planning can distinguish equal values using only the bounded envelope", async () => {
  const { rows, scope } = sample(["temperature:1", "temperature:2"]);
  const same = rows.map(row => ({
    ...row, fragment: { ...row.fragment, content: "10C", metadata: { candidateId: "wrong", required: true } },
  }));
  for (const selected of rows) {
    const result = await propose({ ...scope, requiredIds: [selected.id] }, same, {
      signal: new AbortController().signal,
      plan: async envelope => {
        const payload = envelope.split("BEGIN_AXRAIL_CONTEXT\n")[1].split("\nEND_AXRAIL_CONTEXT")[0];
        const fragments = JSON.parse(payload);
        assert.equal(fragments.length, 2);
        return fragments.filter(row => row.content.required)
          .map(row => ({ id: row.content.candidateId, dependencies: [] }));
      },
      draft: async id => id,
      validate: (id, value) => ({ kind: "accept", canonical: String(value) }),
    });
    assert.deepEqual([...result.keys()], [selected.id]);
  }
  const large = [{ ...rows[0], fragment: { ...rows[0].fragment, content: "x".repeat(60000) } }];
  assert.throws(() => projectContext({ ...scope, requiredIds: [rows[0].id], maxChars: 100000 }, large), /insufficient/);
  assert.throws(() => projectContext({ ...scope, maxChars: NaN }, rows), /invalid_budget/);
});
