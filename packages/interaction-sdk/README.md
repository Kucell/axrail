# @axrail/interaction-sdk

Headless AI interaction core and typed plugin SDK for Axrail-powered engineering applications.

> Status: **post-RC / pre-stable on Axrail `main`**. This package is not part of the published npm `0.1.0-rc.1` artifact.

## Purpose

Third-party HMI, SCADA, CAD/CAE, robot, MES and engineering applications can keep their own UI while reusing one Axrail-owned interaction pipeline:

```text
Existing AI Chat / Canvas
          ↓
   InteractionRuntime
    ├─ explicit Selection
    ├─ Adapter Context
    ├─ plugin Context
    ├─ context budget
    ├─ normalized events
    └─ PluginHost
          ↓
     HarnessRuntime
          ↓
 Agent / governed Tools
          ↓
ChangeSet / Transaction
          ↓
       Adapter
```

The plugin model is intentionally scoped to the interaction layer.

Interaction plugins do **not** receive direct Policy, Approval, TransactionRuntime or privileged mutation handles from this SDK.

## Minimal runtime

```ts
import { InteractionRuntime } from "@axrail/interaction-sdk";

const interaction = new InteractionRuntime({
  harness,
  model,
  systemPrompt: "You are an engineering assistant.",
});

interaction.subscribe((event) => {
  switch (event.type) {
    case "interaction.context.collected":
      // update UI status
      break;

    case "interaction.agent.event":
      // bridge Agent/Tool lifecycle into the product UI
      break;

    case "interaction.turn.completed":
      // refresh the engineering view when appropriate
      break;

    case "interaction.turn.failed":
      // show an explicit failure state
      break;
  }
});

const result = await interaction.send({
  message: "Align the selected pumps horizontally",
  providerId: "vendor-hmi",
  artifactIds: ["project:123"],
  selection,
});
```

## Plugin

```ts
import type {
  InteractionPlugin,
} from "@axrail/interaction-sdk";

export const engineeringContextPlugin: InteractionPlugin = {
  id: "vendor.engineering-context",
  version: "1.0.0",

  setup(api) {
    const disposeContext = api.registerContextContributor({
      id: "vendor.current-work-area",

      async contribute(turn) {
        return {
          kind: "vendor.work-area.context",
          content: await readNormalizedWorkArea(turn),
          metadata: {
            purpose: turn.purpose,
          },
        };
      },
    });

    const disposeBefore = api.registerBeforeTurn((turn) => {
      if (!turn.providerId) {
        throw new Error("Provider is required");
      }
    });

    const disposeEvents = api.onEvent((event) => {
      // Observational UI/telemetry extension.
      console.debug(event.type);
    });

    return () => {
      disposeEvents();
      disposeBefore();
      disposeContext();
    };
  },
};

await interaction.mount(engineeringContextPlugin);
```

Plugin setup is locally transactional: if setup throws after making registrations, the host removes those registrations and the plugin is not considered mounted.

## HMI scoped editing

Combine with `@axrail/hmi-adapter-kit`:

```ts
import {
  hmiRegionSelection,
} from "@axrail/hmi-adapter-kit";

const selection = hmiRegionSelection({
  selectionId: "sel:456",
  providerId: "vendor-hmi",
  projectId: "project:123",
  screenId: "screen:overview",
  componentIds: ["pump-101", "valve-102"],
  bounds: {
    x: 100,
    y: 60,
    width: 600,
    height: 300,
    coordinateSpace: "screen:overview",
  },
});

await interaction.send({
  message: "Move the pump left and valve right",
  providerId: "vendor-hmi",
  artifactIds: ["project:123"],
  selection,
});
```

The HMI/editor still owns hit testing and mutable UI selection. The Interaction Runtime receives a frozen Selection snapshot for the current turn.

## Context rules

Interaction context is assembled from:

```text
SelectionContext
+
explicit Adapter Context
+
InteractionPlugin Context
```

The SDK:

- validates Selection provider scope;
- validates Adapter Context provider scope;
- excludes sensitive context unless explicitly enabled;
- wraps context as untrusted engineering data;
- enforces a context character budget;
- fails rather than silently truncating an over-budget context.

## Plugin extension points

First version:

- `registerModel()`
- `registerContextContributor()`
- `registerBeforeTurn()`
- `registerAfterTurn()`
- `onEvent()`

Failure semantics:

- Context contributor failure: fail the turn before Agent execution.
- Before-turn failure: fail closed before Agent execution.
- After-turn failure: observational; does not rewrite completed Agent truth.
- Event observer failure: observational; isolated.

## First-version limitations

The first implementation is deliberately **turn-oriented**.

It does not yet freeze:

- persisted multi-turn conversation continuation;
- streaming token/delta UI contracts;
- plugin package discovery;
- plugin marketplace conventions;
- untrusted plugin sandboxing;
- React/Vue chat components.

Future conversation continuation should converge on authoritative Harness Session/Event semantics instead of creating another transcript store.

## Architecture

See:

- `docs/architecture/interaction-sdk-plugin-architecture.md`
- RFC-0011
- RFC-0010 for Selection Context
- AI-native HMI integration guide


## Model registry and switching

For multiple selectable models, use `ModelRegistry`:

```ts
import {
  InteractionRuntime,
  ModelRegistry,
} from "@axrail/interaction-sdk";

const models = new ModelRegistry();

models.register({
  descriptor: {
    id: "fast",
    providerId: "vendor-a",
    displayName: "Fast model",
    capabilities: {
      toolCalling: true,
      reasoning: false,
    },
  },
  provider: fastProvider,
});

models.register({
  descriptor: {
    id: "reasoning",
    providerId: "vendor-b",
    displayName: "Reasoning model",
    capabilities: {
      toolCalling: true,
      reasoning: true,
    },
  },
  provider: reasoningProvider,
});

const interaction = new InteractionRuntime({
  harness,
  models,
  defaultModelId: "fast",
});

const available = interaction.models.list();

await interaction.send({
  message: "Modify the selected engineering objects",
  providerId: "vendor-hmi",
  modelId: "reasoning",
  requiredModelCapabilities: ["toolCalling", "reasoning"],
  selection,
});
```

Resolution order:

```text
send.modelId
  ↓
defaultModelId
  ↓
single registered model
  ↓
otherwise fail closed
```

No automatic routing or silent fallback is performed in the first version.

### Model plugin

Interaction plugins may register model providers:

```ts
const modelPlugin: InteractionPlugin = {
  id: "vendor.private-model",

  setup(api) {
    return api.registerModel({
      descriptor: {
        id: "factory-model",
        providerId: "vendor-private",
        capabilities: {
          toolCalling: true,
        },
      },
      provider: privateProvider,
    });
  },
};
```

Model registration follows plugin rollback/unmount semantics.

### Credential boundary

`InteractionModelDescriptor` contains no credential field.

Keep credentials inside the concrete model provider:

```ts
new OpenAICompatibleResponsesProvider({
  model: "your-model",
  apiKey: async () => secretStore.get("MODEL_API_KEY"),
});
```

Do not copy model credentials into Selection, Context, interaction events, model descriptors or audit metadata.

### Provenance

Each Interaction result/event identifies:

```text
modelId
modelProviderId
runtimeProviderId
```

This is provenance, not Approval/Policy authority.

See `docs/architecture/model-registry-runtime-selection.md` and RFC-0012.

## Preferred multi-provider model bridge

For v0.2, use `@axrail/model-ai-sdk` with the Vercel AI SDK provider ecosystem instead of adding a hand-written Axrail HTTP client for every model vendor.

```ts
import { AiSdkModelProvider } from "@axrail/model-ai-sdk";
// import the Vercel AI SDK provider package your product actually uses.

const provider = new AiSdkModelProvider({
  id: "engineering-model-runtime",
  model: vendorLanguageModel,
});

interaction.models.register({
  descriptor: {
    id: "engineering-model",
    providerId: "vendor",
    capabilities: {
      toolCalling: true,
    },
  },
  provider,
});
```

The embedding product owns provider-package installation and credentials. Axrail does not require Vercel AI Gateway. The bridge performs one model step and does not execute engineering Tools itself.

## Published integration baseline

For real product integration, pin the published prerelease:

```bash
pnpm add @axrail/interaction-sdk@0.2.0-alpha.1
```

The npm prerelease uses the `next` dist-tag. An npm package page may still show `0.1.0-rc.1` as its default visible version because `latest` / `rc` were intentionally not moved.

Verify the exact package directly:

```bash
npm view @axrail/interaction-sdk@0.2.0-alpha.1 version
```

Use the exact `0.2.0-alpha.1` version in HMI integration repositories so later prereleases cannot silently change the resolved Axrail baseline.

## Continuing an interaction on the v0.2 development line

Each `send()` builds a new turn. The host should use a fresh session ID (or let
the runtime allocate one). A session ID is not a transcript-resume token.
For “change just the curve color”, reload the committed project, resolve the
current selection and pass the relevant artifact IDs and a minimal summary
again. Revalidate the revision before writing. Never carry an approval forward.

- The runtime collects scoped Adapter and plugin context per request. Sensitive
  fragments require explicit opt-in each time. On a provider switch, discard
  the old selection. A provider mismatch fails before model invocation.
- Mounted plugins and model registrations outlive a turn. Host code owns
  transcript retention and must partition its own caches by user and project.
  The SDK cannot erase data already retained by a plugin or model provider.
- Selection order is explicit model ID, configured default, then the only
  registered model. Unknown IDs, ambiguity and unmet required capabilities
  fail closed. Model identity does not grant execution rights.
- Treat turn/event payloads, plugin hooks and context serialization as
  pre-stable. Pin package versions and replay host contract tests on upgrade.
  Do not persist the prompt envelope as a project format.

## Experimental draft-only API (RFC-0017 A/B)

Import `experimentalDrafts` from `@axrail/interaction-sdk`. Its `projectContext(scope, rows)` and
`propose(scope, rows, host)` are explicit opt-ins. They do not change `InteractionRuntime.send`.
The result is an unapproved map of draft values. No execution handles are provided.

Create a fresh scope per turn, bound to the actor, selection, permissions and revision.
Filter fields before passing trusted projections. Put visible mandatory dependencies in
`requiredIds`, and only editable members of that set in `targetIds`. Never infer write
authority from model responses. The selection still needs verification at preview and commit.

The serialized envelope is capped at 50,000 characters. Use `host.inputBudget` for a
model-specific limit. Its synchronous measure callback must account for the actual prompt
format, prior node results, repair feedback, tool overhead and output reserve. The SDK checks
each estimate before dispatch. Omitting this option only bounds envelope characters and
call counts. The host must handle model timeouts, raw input validation and durable recovery.
