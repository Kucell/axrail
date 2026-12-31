import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("restart after a persisted uncertain snapshot only observes the original transaction", () => {
  const dir = mkdtempSync(join(tmpdir(), "axrail-restart-"));
  const worker = fileURLToPath(new URL("./fixtures/approval-recovery-worker.ts", import.meta.url));
  try {
    for (const phase of ["write", "read", "read"]) {
      const child = spawnSync(process.execPath, ["--import=tsx", worker, phase, dir], {
        encoding: "utf8", timeout: 15000,
      });
      assert.ifError(child.error);
      assert.equal(child.status, phase === "write" ? 73 : 0, child.stderr);
      assert.equal(readFileSync(join(dir, "effect"), "utf8"), "tx-restart\n");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
