import assert from "node:assert/strict";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { digestChangeSet } from "../../packages/changesets/src/index.ts";
import {
  assessUncertainTransaction, TransactionRuntime, type TransactionRecord,
} from "../../packages/transactions/src/index.ts";

const [, , mode, root] = process.argv;
const effect = join(root, "effect");
const checkpoint = join(root, "transaction.json");
const providerId = "fixture-hmi";

async function main() {
  if (mode === "write") {
    const runtime = new TransactionRuntime({
      allowWithoutPolicy: true, // Isolated synthetic L1 fixture only.
      effectFailureMode: "uncertain",
      idFactory: () => "tx-restart",
      executor: {
        id: "fixture", mode: "best_effort",
        apply(tx) {
          appendFileSync(effect, tx.id + "\n", { flush: true });
          throw new Error("lost acknowledgement");
        },
      },
      onEvent(event, record) {
        if (event.state !== "execution_uncertain") return;
        writeFileSync(checkpoint, JSON.stringify(record), { flush: true });
        // Stop before execute() can return a receipt to its caller.
        process.exit(73);
      },
    });
    await runtime.execute({
      id: "fixture-edit", protocolVersion: "0.1", artifacts: [],
      operations: [{ op: "update", target: "curve", risk: { level: "L1" } }],
    }, { adapterIds: [providerId] });
    assert.fail("expected process interruption at the persisted uncertain snapshot");
  } else {
    assert.equal(mode, "read");
    const tx: TransactionRecord = JSON.parse(readFileSync(checkpoint, "utf8"));
    assert.equal(tx.id, "tx-restart");
    assert.equal(tx.state, "execution_uncertain");
    const result = await assessUncertainTransaction(tx, {
      providerId,
      async readback(t) {
        assert.equal(readFileSync(effect, "utf8"), t.id + "\n");
        return {
          providerId, transactionId: t.id, changeSetDigest: await digestChangeSet(t.changeSet),
          observedAt: new Date().toISOString(), observation: "effect_present",
          evidenceRef: "fixture:effect",
        };
      },
    });
    assert.equal(result.outcome, "observed_applied");
    assert.equal(result.retrySafe, false);
    assert.equal(tx.state, "execution_uncertain");
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
