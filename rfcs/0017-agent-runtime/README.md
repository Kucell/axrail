# RFC-0017 · 可恢复的工程 Agent 与运行时接入

2026-12-31 · Proposed · [评审议题 #43](https://github.com/Kucell/axrail/issues/43) · [路线图](../../docs/roadmap.md)

**待决定**：是否允许原生循环与外部运行时共用同一套上下文、计划预算和恢复协议，并只由宿主提交工程变更？建议分四次验证。此文所有新增类型、默认值和指标均为评审候选，不承诺发布，不更改 v0.2 Beta 门槛。

## 1. 现状与取舍

基线为 [639808f0](https://github.com/Kucell/axrail/commit/639808f02bd562169c12f889ed734219fa1eec1d)。[RFC-0016](../0016-engineering-artifact-generation/README.md) 定义模型草案与领域验证，本提案只处理生成前、修复期间和中断后的控制流程。

| 现有实现 | 保留 | 提议补充 |
|---|---|---|
| [交互入口](../../packages/interaction-sdk/src/runtime.ts)、[上下文封装](../../packages/interaction-sdk/src/context.ts) | 逐轮选区、执行方核对、非可信数据标识、默认 50,000 字符硬上限 | A 在封装前做来源授权、预算和检索 |
| [AgentLoop](../../packages/agent/src/loop.ts) | 默认最多 16 步、顺序工具执行与取消信号 | B 增加跨重试的总预算、草案验证和停止条件 |
| [事件回放](../../packages/events/src/replay.ts)、[事务回查](../../packages/transactions/src/readback.ts) | 回放只重建视图，回查维持 retrySafe=false | C 区分计划进度和真实工程效果，加入单写者与故障注入 |
| [HarnessRuntime](../../packages/harness/src/runtime.ts) | 宿主管理 Adapter、策略与 executeChangeSet | D 仅替换建议生成端，保留模型选择、敏感数据授权和审批职责 |

### 上游机制如何落到 Axrail

| 一手资料 | 借鉴方式 | 边界与代价 |
|---|---|---|
| DeepSeek [Agent Loop](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/core/agent-loop/README.md) | 借鉴压缩后重建上下文、恢复前修复中断轮次。记录已接纳的步骤，再向 UI 确认 | 重新构建时必须重查授权及工程版本。历史摘要不能恢复选区或授权 |
| DeepSeek [工具管线](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/tool-execution-pipeline.md)和[能力接口](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/capability-seams.md) | 注册、执行、结果记录分开。运行时只拿到请求范围的能力视图 | 不引入第二套插件内核。审批不可用时停止。工程变更不能走通用工具快捷路径 |
| Vercel [Loop Control](https://ai-sdk.dev/docs/agents/loop-control) | 逐步缩减工具集合，按结果决定是否继续 | 预算检查放在宿主，每次模型和工具调用前执行。禁止外层循环与 Provider 内层循环各自重置限额 |
| LangGraph [Persistence](https://docs.langchain.com/oss/javascript/langgraph/persistence) | 区分线程检查点与跨线程存储，支持在人工确认前暂停 | 首版只恢复单次任务。工作流恢复点无法证明外部工程是否已写入 |
| OpenAI Agents SDK [Handoffs](https://openai.github.io/openai-agents-python/handoffs/) | 移交时过滤历史，接收方拿显式输入 | 默认不传整段历史。切换运行时需重新投影数据，不继承执行权 |

以上为 2026-12-31 查阅的设计参考，链接可能随上游更新。没有引入运行依赖或声称完成互操作测试。

## 2. 同一条写入路径

```mermaid
flowchart TD
  H[宿主核实身份和工程版本] --> C[构建本轮上下文]
  C --> R[原生或外部运行时]
  R --> P[结构化草案]
  P --> V{领域校验}
  V -->|可修复且有预算| R
  V -->|拒绝或超限| S[停止并报告]
  V -->|通过| A[可信预览与审批]
  A --> T[Harness 事务与持久审计]
  T --> E[工程验证与提交]
  T -->|效果不明| U[只读回查与人工核对]
```

A、B、C、D 是能力编号。原生模式先行，新增功能逐项显式启用。未启用时维持旧入口和默认行为。启用后依赖缺失必须报告并停在只读或草案状态，不自动退回有写权限的旧路径。

## 3. A · 上下文选择

1. 宿主在每次 send 冻结主体、租户、执行方、工程、版本、选区及有效期。来源包括 selection、Adapter、插件和只读工具结果。所有来源在送模前统一按字段白名单过滤，敏感字段需本轮显式授权。工具输出同样视作数据。
2. 必选项为当前目标、版本和经过授权的目录约束。其余片段按直接依赖、距离、稳定 ID 排序，相同来源与版本去重。仅按引用补取缺失片段，每次都消耗读预算。不能用同名对象替代失效 ID。
3. 模型预算为窗口减去系统、工具、历史、输出预留及安全余量。使用模型匹配的计数器，缺失时使用宿主验证的保守上界，否则拒绝不确定请求。字符硬上限仍对完整封装生效。可选片段整项舍弃，必选项超限时返回 context_insufficient，不调用模型。禁止截断结构或删除约束。
4. 首版仅在本轮缓存，键包含上述范围、权限版本、来源版本和运行时。切换执行方、撤权、刷新版本即失效。摘要保留出处和时间，仅用于检索提示。审计只记片段类别、数量、预算、舍弃原因及脱敏引用。

## 4. B · 受限规划与修复

计划节点包含 id、依赖、输入引用、目标范围、只读或草案类型、成功判据。宿主拒绝环、缺失依赖、越界目标及同一对象的冲突提案。首版串行运行，节点只能请求允许的读取或产生草案。编译、预览、审批、提交由宿主完成。

候选默认每次任务最多 16 次模型请求、32 次读取、2 次修复、120 秒主动执行时间。取调用方与宿主上限中的较小值，SDK 隐式重试须禁用或逐次计费。启动前扣减并持久记录，重启不返还，审批等待另有有限期限。无法计量的运行时不能进入受控写入试点。

| 结果 | 宿主动作 |
|---|---|
| 可定位的格式或布局错误 | 仅回传错误码、字段路径和允许值。修正后重新编译并完整校验 |
| 变量缺失、单位歧义、选区失效 | 请求澄清或重新取数，不猜测绑定 |
| 同一规范化草案与错误指纹重复、预算耗尽、用户取消 | 停止，保留最后一次合法草案引用，不执行 |
| 权限拒绝、撤权、版本冲突、提交结果不明 | 禁止自动修复和更换执行方绕过。冲突重读，未知效果转 C |

预览后的任何修改都生成新版本并废弃旧审批。摘要从宿主保存的 ChangeSet 计算并传入 expectedChangeSetDigest，执行前再校验主体、执行方、版本和撤权状态。该参数在主线可选，本试点要求必传。无等价校验的旧版本保持只读。

## 5. C · 持久化恢复

候选 CheckpointV1 存 schemaVersion、runId、planRev、stepId、attempt、runtimeId/version、scopeRef、sourceVersions、remainingBudget、eventCursor、epoch、phase、transactionId、changeSetDigest、evidenceRefs。写入前必须具备事务标识与摘要。仅存受控引用，不存凭据、完整对话、模型内部推理或可重放审批票据。

单写者通过持久存储的条件更新取得递增 epoch。每次推进校验旧游标和 epoch，在实际写边界也须拒绝失效持有者。无法约束旧进程时禁止自动接管写入。追加日志先持久化，再更新派生快照。快照落后可从连续日志重建，超前、断档、未知版本或证据损坏均停止。JSONL 参考实现不能单独证明跨进程互斥。

| 崩溃位置 | 恢复规则 | 禁止项 |
|---|---|---|
| 规划或只读阶段 | 重新授权，验证版本并从最后确认的节点继续 | 不继承敏感授权或重置预算 |
| 等待或已经获得审批，尚无执行意图且日志完整 | 重新预览并申请新决定 | 不消费旧批准 |
| 持久记录执行意图后，含调用前瞬间、返回丢失、提交检查点失败 | 同一事务进入只读核对。宿主保留未决状态，只有符合 execution_uncertain 的事务调用 assessUncertainTransaction | 不自动重放 apply、save、commit 或补偿 |
| 已确认提交，客户端未收到响应 | 返回已保存结果，校验事务和摘要一致 | 不新建事务 |

试点要求明确启用保守不确定状态和严格审计。执行前必需记录失败则零写入。后置记录失败不得宣称零写入。observed_applied、observed_absent、unresolved 均不赋予重试权。回查只是证据；需要后续动作时另行核对并审批。

## 6. D · 运行时最小接口草案

```ts
type Suggestion =
  | { kind: "read"; capabilityId: string; args: unknown }
  | { kind: "draft"; value: unknown }
  | { kind: "clarify" | "stop"; reason: string }

interface RuntimePortV1 {
  readonly protocol: 1
  readonly runtimeId: string
  readonly version: string
  next(input: Readonly<{
    runId: string
    turnId: string
    stepId: string
    context: string
    readCapabilities: readonly string[]
    remainingCalls: number
  }>, signal: AbortSignal): Promise<Suggestion>
}
```

宿主根据配置选择唯一实现，记录 runtimeId、模型标识与工程 providerId 三个不同维度。每次 next 最多产生一个建议。宿主在原始字节入口限制大小和深度，拒绝重复键、未知字段、未登记能力及迟到结果，校验后才构造内部对象。仅靠 TypeScript 类型不能提供隔离。

原生实现复用 AgentLoop 的受限工具视图，外部首选一个只返回建议的桥接样例。禁止传递 Harness 实例、可写 MCP 会话、任意网络工具或宿主凭据。外部运行时若有独立写凭据或无法证明隔离，只用合成数据做离线评估。超时或取消时宿主停止接纳返回值，已开始的工程效果转 C。切换运行时创建新轮，未知协议版本直接拒绝。

## 7. 分批验收与回退

固定模型替身、脱敏目录、时钟、版本和故障点。每例记录输入版本、调用数、预算、审批次数、写入次数、末状态和审计引用。与关闭新功能的原生基线对照，上报延迟与 token 差异，不预设收益。

| 批次 | 正例 | 必须阻断的反例 |
|---|---|---|
| A · 依赖现有 Interaction SDK | 1 万条合成变量中保留唯一选中依赖。相同输入重排后输出一致 | 跨工程同名对象、插件敏感字段、必选超限。禁止泄漏，必选超限时模型调用 0 |
| B · 依赖 A | 非法颜色一次修复后仅变更选中曲线，批准后应用一次 | 重复错误、依赖环、共享样式越界、修复后沿用旧审批。写入 0 |
| C · 可与 A 并行 | 新进程恢复只读任务，已提交事务只返回原回执 | 在各持久化边界杀进程，双恢复者争用，证据丢失或畸形。新增写入 0，未决不可报成功 |
| D · 依赖 A/B/C | 原生和外部桥接对同一固定建议序列得到相同范围、策略结果和变更摘要 | 伪造 approval、越权工具、迟到结果、版本错配。写入 0，拒绝原因可追溯 |

验收先跑 [RFC-0016 的趋势图案例](../0016-engineering-artifact-generation/README.md)，再用离线第二领域复验，不接实时设备。各批次独立 PR、固定 SHA、独立复核，沿用 Node 22/24/26、覆盖率和包消费门槛。出现未授权数据、预算重置、重复写入或不完整审计即停用对应扩展。保留未决记录及兼容读取器，禁止降级重放。

## 8. 请求评审

1. A 的必选上下文、拒绝条件与 B 的预算是否足够支撑首个工程场景？
2. C 的写边界能否验证 epoch？不支持的 Adapter 是否接受仅人工恢复？
3. D 是否保持单步提议接口？建议首版不开放并行写入、动态装载或跨运行时热续接。

本提案沿用 RFC-0010 至 0013 的选区、插件和模型职责。[RFC-0015](../0015-decision-intelligence-evaluation/README.md) 可提供风险建议，不得授权。Cortex 开发记录和产品检查点分开存放。

### RFC-0016 联合验收补充

- 原始输入校验在首次解析前执行。已解析的 Provider 对象无法证明没有重复键，缺少原始输入证据时不得标为通过。
- 比较预览及重开后的有效属性，沿共享引用检查影响范围。单一路径差异不足以证明未影响其他对象。
- 补偿须确认当前版本与原操作归因，以最小变更重新预览和审批。禁止覆盖完整快照。无法确认时保留未决并转人工。
