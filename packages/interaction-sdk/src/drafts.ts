import { buildInteractionContextEnvelope } from "./context.js";
import type { InteractionContextFragment } from "./types.js";

// The host supplies authorized projections, never raw tool responses or secrets.
export type Candidate = Readonly<{
  id: string;
  scopeId: string;
  revision: string;
  distance: number;
  fragment: InteractionContextFragment;
}>;

export type Scope = Readonly<{
  providerId: string;
  scopeId: string;
  revision: string;
  requiredIds: readonly string[];
  /** Editable subset of the context required for this particular turn. */
  targetIds: readonly string[];
  permittedIds: ReadonlySet<string>;
  sensitiveIds: ReadonlySet<string>;
  maxChars: number;
}>;

export function projectContext(scope: Scope, candidates: readonly Candidate[]) {
  const allowed = new Map<string, Candidate>();
  if (!scope.requiredIds.length || !scope.scopeId.trim() || !scope.providerId.trim() || !scope.revision.trim()) {
    throw new Error("missing_scope");
  }
  const required = new Set(scope.requiredIds);
  const targets = new Set(scope.targetIds);
  if (!targets.size || [...targets].some(id => !required.has(id))) throw new Error("invalid_targets");
  for (const c of candidates) {
    if (c.scopeId !== scope.scopeId || c.fragment.providerId !== scope.providerId || c.revision !== scope.revision ||
        !scope.permittedIds.has(c.id) ||
        (c.fragment.sensitive && !scope.sensitiveIds.has(c.id))) continue;
    if (!c.id.trim() || !Number.isSafeInteger(c.distance) || c.distance < 0 || allowed.has(c.id)) {
      throw new Error("invalid_or_ambiguous_fragment");
    }
    allowed.set(c.id, c);
  }
  const entries = Array.from(allowed.values()).sort((a, b) =>
    Number(required.has(b.id)) - Number(required.has(a.id)) ||
    a.distance - b.distance || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1));
  if (Array.from(required).some(id => !allowed.has(id))) throw new Error("context_insufficient");

  // Measure each serialized fragment once. Include envelope overhead and commas.
  if (!Number.isSafeInteger(scope.maxChars) || scope.maxChars < 1) throw new Error("invalid_budget");
  const limit = Math.min(scope.maxChars, 50_000);
  const empty = buildInteractionContextEnvelope([], limit).length;
  let size = empty;
  const fragments: InteractionContextFragment[] = [];
  const ids: string[] = [];
  for (const { id, fragment } of entries) {
    const projected = {
      ...fragment,
      content: { candidateId: id, required: required.has(id), target: targets.has(id), value: fragment.content },
    };
    const cost = buildInteractionContextEnvelope([projected], Number.MAX_SAFE_INTEGER).length
      - empty + Number(ids.length > 0);
    if (size + cost > limit) {
      if (required.has(id)) throw new Error("context_insufficient");
      continue;
    }
    fragments.push(projected);
    ids.push(id);
    size += cost;
  }
  return { ids, envelope: buildInteractionContextEnvelope(fragments, limit) };
}

export type Node = Readonly<{ id: string; dependencies: readonly string[] }>;
export type Verdict =
  | { kind: "accept"; canonical: string }
  | { kind: "repair"; canonical: string; code: "format" | "layout" }
  | { kind: "stop" };

export type ModelInput = Readonly<{
  envelope: string;
  target?: string;
  inputs: readonly string[];
  feedback?: string;
}>;

export type Host = {
  /** Host accounts for model-specific framing, instructions and output reserve. */
  inputBudget?: Readonly<{ limit: number; measure: (input: ModelInput) => number }>;
  signal: AbortSignal;
  plan: (context: string) => Promise<readonly Node[]>;
  draft: (id: string, context: string, inputs: readonly string[], error?: string) => Promise<unknown>;
  validate: (id: string, draft: unknown) => Verdict;
};

// No executor or approval handle is exposed. Results are unapproved drafts only.
export async function propose(scope: Scope, candidates: readonly Candidate[], host: Host) {
  const { envelope } = projectContext(scope, candidates);
  let remaining = 16;
  let repairs = 2;
  const budget = host.inputBudget;
  const charge = (input: ModelInput) => {
    host.signal.throwIfAborted();
    if (remaining-- <= 0) throw new Error("call_budget");
    if (budget !== undefined) {
      const measured = budget.measure(input);
      if (!Number.isSafeInteger(budget.limit) || budget.limit < 1 ||
          !Number.isSafeInteger(measured) || measured < 1 || measured > budget.limit) {
        throw new Error("input_budget");
      }
    }
    host.signal.throwIfAborted();
  };
  const targets = new Set(scope.targetIds);
  charge({ envelope, inputs: [] });
  const plan = await host.plan(envelope);
  host.signal.throwIfAborted();
  if (!Array.isArray(plan) || !plan.length || plan.length > remaining) throw new Error("plan_size");

  const pending = new Map<string, string[]>();
  for (const node of plan) {
    if (!node || !targets.has(node.id) || pending.has(node.id) ||
        !Array.isArray(node.dependencies) || node.dependencies.length > plan.length ||
        new Set(node.dependencies).size !== node.dependencies.length) throw new Error("invalid_node");
    pending.set(node.id, [...node.dependencies]);
  }
  const ordered = new Map<string, string[]>();
  while (pending.size) {
    const next = Array.from(pending).find(([, deps]) => deps.every(id => ordered.has(id)));
    if (!next) throw new Error("cycle_or_missing_dependency");
    ordered.set(...next);
    pending.delete(next[0]);
  }

  const results = new Map<string, string>();
  for (const [id, deps] of ordered) {
    const seen = new Set<string>();
    let feedback: string | undefined;
    for (;;) {
      const inputs = Object.freeze(deps.map(key => results.get(key)!));
      charge({ envelope, target: id, inputs, feedback });
      const draft = await host.draft(id, envelope, inputs, feedback);
      host.signal.throwIfAborted();
      const verdict = host.validate(id, draft);
      if (verdict.kind === "accept") {
        results.set(id, verdict.canonical);
        break;
      }
      if (verdict.kind !== "repair" || !["format", "layout"].includes(verdict.code)) {
        throw new Error("requires_review");
      }
      const key = JSON.stringify([verdict.canonical, verdict.code]);
      if (seen.has(key)) throw new Error("repeated_failure");
      if (repairs-- <= 0) throw new Error("repair_budget");
      seen.add(key);
      feedback = verdict.code;
    }
  }
  host.signal.throwIfAborted();
  return results;
}
