# Architecture

Axrail separates Agent intent from governed execution. Durable engineering changes should converge on explicit ChangeSet + Transaction semantics, while Adapters provide vendor/domain-specific execution boundaries.

## Documents

- [Agent 架构图与接入模式](agent-runtime.md) · [版本路线](../roadmap.md) — current execution path and proposed extensions.

- [Architecture and Design](design.md) — current implemented composition model, execution boundaries, package architecture, Adapter/MCP/HMI boundaries, Transactional Mutation direction, and updated roadmap.
- [RFC-0009 Transactional Mutation Pipeline](../../rfcs/0009-transactional-mutation/README.md) — convergence path from governed Tool intent to ChangeSet + Transaction execution.
- [Interactive Selection and Scoped HMI Editing](interactive-selection-scoped-editing.md) — product-owned canvas interaction with explicit Axrail Selection Context and governed scoped editing.
- [Interaction SDK Core + Plugin Architecture](interaction-sdk-plugin-architecture.md) — headless product-facing interaction core with typed, reversible plugins above Harness governance.
- [Model Registry and Runtime Model Selection](model-registry-runtime-selection.md) — explicit model registration, per-turn switching, capabilities and provenance while Harness stays model-agnostic.
- [RFC-0010 Interactive Selection Context](../../rfcs/0010-interactive-selection-context/README.md) — vendor-neutral selection snapshot and HMI scoped-editing boundary.
- [RFC-0016 工程产物生成与验证](../../rfcs/0016-engineering-artifact-generation/README.md) — 提案。通过可编辑的 HMI 工程验证草案、预览、审批和回读，再评估离线焊接仿真。
- [RFC-0017 可恢复的工程 Agent 与运行时接入](../../rfcs/0017-agent-runtime/README.md) — 提案。上下文预算、规划修复、持久化恢复及外部运行时的权限边界。
- [RFC-0015 决策智能与工业 Agent 评估体系](../../rfcs/0015-decision-intelligence-evaluation/README.md) — 设计候选：Jev/System One 辅助分类、风险初筛、路由和可重复评估；不授予执行权限。
- [RFC-0014 跨语言工业 AI 治理契约与受限设备 Go 运行时](../../rfcs/0014-constrained-device-go-runtime/README.md) — 待评审：统一可移植治理协议、HMI/焊接仿真/工业终端三场景、Go 只读参考 Runner、Rust/Go 同负载选型 PoC、G0—G5 验收与跨语言一致性；尚未实现 Go/Rust SDK。

## Current runtime model

```text
HarnessRuntime
    │
    ├── Agent
    ├── ToolRuntime
    ├── AdapterHost
    ├── TransactionRuntime
    ├── EventStore / Sessions
    ├── Policy
    ├── Validation
    └── Approval
```

`HarnessRuntime` + `AdapterHost` is the supported composition model.

`@axrail/core` remains private/experimental capability/plugin research and is not the supported runtime kernel.

## Governed execution model

```text
Agent / Human Intent
        ↓
Governed Tool / Change Proposal
        ↓
ChangeSet
        ↓
Transaction
   ├─ Policy
   ├─ Validation
   ├─ Approval
   └─ Audit
        ↓
Adapter / MCP
        ↓
Controlled Effect
        ↓
Commit / Rollback / Explicit Uncertainty
```

For durable L2/L3 engineering mutations, the roadmap direction is to make ChangeSet + Transaction the normal execution path rather than allow direct Tool effects to become a parallel privileged mutation architecture.

## RFCs

1. [RFC-0001 Artifact Model](../../rfcs/0001-artifact-model/README.md)
2. [RFC-0002 ChangeSet Protocol](../../rfcs/0002-changeset-protocol/README.md)
3. [RFC-0003 Transaction Runtime](../../rfcs/0003-transaction-runtime/README.md)
4. [RFC-0004 Capability & Plugin Model](../../rfcs/0004-capability-plugin-model/README.md) — exploratory; generic kernel is not on the supported runtime path.
5. [RFC-0005 Tool Runtime & Risk Model](../../rfcs/0005-tool-runtime-risk-model/README.md)
6. [RFC-0006 Adapter Protocol](../../rfcs/0006-adapter-protocol/README.md) — implemented foundation; advanced transaction semantics under convergence.
7. [RFC-0007 Policy & Approval Model](../../rfcs/0007-policy-approval-model/README.md)
8. [RFC-0008 Event & Session Model](../../rfcs/0008-event-session-model/README.md)
9. [RFC-0009 Transactional Mutation Pipeline](../../rfcs/0009-transactional-mutation/README.md) — current post-RC transactional mutation foundation.
10. [RFC-0010 Interactive Selection Context](../../rfcs/0010-interactive-selection-context/README.md) — explicit provider-scoped selection snapshots for scoped engineering editing.
11. [RFC-0011 Headless Interaction SDK and Plugin Model](../../rfcs/0011-interaction-sdk-plugin-model/README.md) — reusable AI interaction core with a constrained plugin extension surface.
12. [RFC-0012 Model Registry and Runtime Model Selection](../../rfcs/0012-model-registry-runtime-selection/README.md) — reusable model picker/selection/capability/provenance contract for the Interaction layer.
13. [RFC-0013 Vercel AI SDK Model Provider Convergence](../../rfcs/0013-ai-sdk-provider-convergence/README.md) — current model-provider bridge strategy; does not grant Tool authority.
14. [RFC-0014 Portable Industrial Governance Contract + Constrained Go Runtime](../../rfcs/0014-constrained-device-go-runtime/README.md) — proposal only; cross-language conformance, three scenario validation and Rust/Go constrained-runtime selection PoC, with separate implementation gates.

15. [RFC-0015 Decision Intelligence & Industrial Agent Evaluation](../../rfcs/0015-decision-intelligence-evaluation/README.md) — proposed advisory decision providers, deterministic safety boundaries, and HMI/welding/edge evaluation gates.
16. [RFC-0016 Engineering Artifact Generation and Verification](../../rfcs/0016-engineering-artifact-generation/README.md) — proposed host-validated drafts, preview evidence and editable project round trips.
17. [RFC-0017 Recoverable engineering agents and runtime integration](../../rfcs/0017-agent-runtime/README.md) — proposed context budgets, bounded repair, recovery and runtime isolation.

## Current architecture workstream

The [current roadmap](../roadmap.md) tracks delivery and acceptance. [Design §17](design.md#17-updated-roadmap) retains the architectural dependencies.

1. Complete beta verification and release preparation on the existing HarnessRuntime + AdapterHost baseline.
2. In parallel, obtain the product integration contract and validate a real HMI edit. Keep mock evidence separate.
3. Use the results to refine recovery and evaluate a second domain before stabilizing further cross-domain contracts.

Deferred until the execution protocol matures:

```text
complex multi-agent orchestration
cloud control plane
vector database platform
GUI studio
plugin marketplace
adapter marketplace
skill marketplace
```

HMI remains the first reference domain, not a generic Harness dependency.

## v0.2 model-provider convergence

- [Model Provider Convergence on Vercel AI SDK](model-provider-ai-sdk-convergence.md) — Node 22.13+ v0.2 baseline and the preferred bridge from Axrail AgentModelProvider to Vercel AI SDK LanguageModel.
- [RFC-0013 Vercel AI SDK Model Provider Convergence](../../rfcs/0013-ai-sdk-provider-convergence/README.md) — provider-protocol convergence without moving Tool execution or governance into the model SDK.

The post-RC/v0.2 compatibility matrix is Node 22 / 24 / 26. Published npm 0.1.0-rc.1 remains historical Node >=20.
