import { experimentalDrafts } from "../../../packages/interaction-sdk/src/index.js";

// This example treats every required variable as a target. In a real integration,
// bind targetIds to the editable selection and keep dependencies read-only.
export type Candidate = experimentalDrafts.Candidate;
type Scope = Omit<experimentalDrafts.Scope, "targetIds">;

export function projectContext(scope: Scope, rows: readonly Candidate[]) {
  return experimentalDrafts.projectContext({ ...scope, targetIds: scope.requiredIds }, rows);
}

export function propose(scope: Scope, rows: readonly Candidate[], host: experimentalDrafts.Host) {
  return experimentalDrafts.propose({ ...scope, targetIds: scope.requiredIds }, rows, host);
}
