# Axrail Roadmap

更新于 2026-12-31 · [架构与阶段编号](architecture/design.md) · [HMI 接入指南](integrations/ai-native-hmi/README.zh-CN.md) · [v0.1 历史计划](roadmap-v0.1.md)

当前优先完成 **v0.2.0-beta.1 的验证与发布准备**。真实 HMI 接入并行推进。后续版本号用于讨论先后顺序，尚未承诺发布日期或稳定 API。

## v0.2 至 v1.0 · 版本目标

[查看五张架构图](architecture/agent-runtime.md) · [实现基线](architecture/design.md) · [RFC-0017](../rfcs/0017-agent-runtime/README.md)

版本号表示讨论顺序。下表把 Agent 能力与既有领域验证放在一起。原设计的 Phase 0 至 6 是工作阶段，不与版本号逐一对应。原型可先做，进入正式实现仍依赖真实 Adapter 和相关协议验证。

| 版本 | Agent 能力 | 工程场景与完成依据 |
|---|---|---|
| v0.2 · 工程执行基础 | 收口事务、交互 SDK 与审计 | Beta 候选按 #31 验证，真实 HMI 单列验收，发布单独批准 |
| v0.3 · 上下文与规划 | A/B、技能声明、受限修复，C 原型 | RFC-0016 温度趋势图可保存重开，局部改色不影响绑定或其他控件 |
| v0.4 · 持久执行 | C、任务级记忆、检查点与进程恢复 | 在离线焊接仿真复验。重启不重复提交 Job，保留 Attempt 与原始结果引用 |
| v0.5 · 多 Agent | 有界任务图、隔离分析、冲突检测 | 两类领域独立验证后再合并并行建议。取消和相互冲突时零写入 |
| v0.6 · 运行时兼容 | D、单步协议与外部桥接 | 原生与至少一个外部运行时通过相同建议、权限和失败矩阵 |
| v0.7 · 工程生成验证 | 将早期单场景扩展至跨领域回归 | HMI 可编辑性与仿真证据各自可复现，缺失证据不得判通过 |
| v1.0 · 稳定协议 | 固定公共 SDK、Adapter 与恢复格式 | 公布兼容矩阵、迁移和回退演练、真实接入证据与发布评审结果 |

v0.5 多 Agent、v0.7 跨领域扩展和 v1.0 稳定化仍需独立提案。版本目标不代表设备认证或生产使用许可。

## 已交付到哪里

| 范围 | 已有证据 | 仍需区分 |
| --- | --- | --- |
| 已发布 [v0.2.0-alpha.1](https://github.com/Kucell/axrail/releases/tag/v0.2.0-alpha.1) | 17 个 npm 包，`next`，Node.js ≥22.13。提供模型接入、选区上下文和绑定执行方的 `executeChangeSet()` | 产品接入固定精确版本。下列主分支改动未随此版本发布 |
| 历史基线 [b3900ffa](https://github.com/Kucell/axrail/commit/b3900ffa707d78dcda687fbeefac5648635be937) · 11 月 17 日 | [CI](https://github.com/Kucell/axrail/actions/runs/44078214685) 的 Node 22/24/26 检查通过。Node 22 通过 215/215 项测试，行、分支、函数覆盖率依次为 98.38%、95.17%、98.01% | [#32](https://github.com/Kucell/axrail/pull/32) 拒绝空白执行方标识。[#33](https://github.com/Kucell/axrail/pull/33) 和 [#34](https://github.com/Kucell/axrail/pull/34) 用模拟 HMI 验证审批拒绝、工程版本冲突时零写入 |
| 主分支的可选保护和回读 | [#35](https://github.com/Kucell/axrail/pull/35) 支持校验预览摘要。[#36](https://github.com/Kucell/axrail/pull/36) 可显式启用不确定状态。[#37](https://github.com/Kucell/axrail/pull/37) 支持只读核对 | 宿主保存可信预览摘要。只读回查保持 `retrySafe: false`，跨进程恢复仍待验证 |
| 合并 [#39](https://github.com/Kucell/axrail/pull/39) 和 [#38](https://github.com/Kucell/axrail/pull/38) 后的主线 [639808f0](https://github.com/Kucell/axrail/commit/639808f02bd562169c12f889ed734219fa1eec1d) | [主线 CI](https://github.com/Kucell/axrail/actions/runs/52481903867) 在 Node 22/24/26 通过，Node 22 为 221/221。新增 6 个异常回读测试 | 异常回读为 `unresolved`，保留原事务状态且不触发新操作。未发布 |

## P0 · 三条可以并行推进的工作

| 工作 | 下一步 | 完成依据 |
| --- | --- | --- |
| Beta 验收 [#31](https://github.com/Kucell/axrail/issues/31) | [验收草稿 #41](https://github.com/Kucell/axrail/pull/41) 补充多轮隔离及模拟 HMI 取消、过期回归。仍须核验批准后撤权和外部审批无响应时的处理 | 在同一候选提交核对跨执行方隔离、审批撤销和超时、审计写入失败、回读和恢复。记录失败用例与脱敏证据，明确标记模拟或真实适配器 |
| 发布准备 [#27](https://github.com/Kucell/axrail/issues/27) | 核验 17 包 Trusted Publishing，移除常规发布路径对长期 npm 令牌的依赖，记录 GitHub 发布权限取舍 | 发布前核对精确提交、版本、升级说明、变更记录及演练。发布后核对 17 包版本、来源证明、`next` 和 Git 标签指向。历史 RC1 事项另见 [#18](https://github.com/Kucell/axrail/issues/18) |
| 真实 HMI 接入（阶段 3） | 等待产品侧登记目标仓库与模块、API/SDK 或扩展接口，并完成[选区设计输入](integrations/ai-native-hmi/product-selection-design-input.zh-CN.md) | 先只读检查，再在设计环境验证一项 L2 组件变更，记录预览、审批、提交、回读和一次失败恢复。公开仓仅保留脱敏证据 |

候选提交沿用[现有 CI](../.github/workflows/ci.yml)。Node 22/24/26 各运行类型检查、测试与打包消费验证，Node 22 的行、分支、函数覆盖率各至少 95%。验证 17 个包和 3 个高级入口。#31 接受明确标记的模拟测试，真实产品验收单独记录。CI 通过后仍需单独审核发布。

## 首个 Text-to-Artifact 验证场景

> 在选中的概览画面添加温度趋势图，绑定已有温度变量，保留其他组件。

1. 产品固定选区、工程版本和组件目录。模型根据可用组件及变量提出结构化草案，缺少变量或单位不匹配时报告问题。
2. 产品适配器将草案转换为现有 ChangeSet。宿主展示差异与实际预览，保存对应摘要。Axrail 执行策略、领域校验和审批检查。
3. 在设计环境应用并核对组件 ID、绑定和未选区域。保存后重开工程，确认可编辑。再要求“只改曲线颜色”，验证增量变更保留原绑定。
4. 用过期选区、预览后替换计划、并发编辑和拒绝审批验证零写入。回执丢失时保留不确定状态并只读核对。记录基线、变更摘要、预览引用、最终版本及回读结果。

通过该场景只证明设计环境中的工程编辑能力。设备部署、实时控制和生产操作均不在范围内。

## 后续候选方向

| 候选阶段 | 交付目标 | 进入下一步需要的证据 |
| --- | --- | --- |
| v0.3 · 工程产物生成与验证 | [RFC-0016](../rfcs/0016-engineering-artifact-generation/README.md) 已提交评审。定义模型草案、领域 Schema、组件目录、增量修改、验证结果与现有 Artifact / ChangeSet 的映射 | 在 [#40](https://github.com/Kucell/axrail/issues/40) 讨论。以温度趋势图案例比较有效草案、无效绑定、越界修改与重复请求。模型无审批权限 |
| v0.4 · 第二领域验证 | 用离线焊接仿真检验相同接口能否表达场景、路径、参数、单位和仿真任务。保留领域引擎与 Job/Attempt 的职责 | 记录模型及引擎版本、输入、轨迹、运动学、碰撞、节拍和失败证据。视频只用于展示。验证失败或证据缺失时不得宣称通过 |
| v0.5+ · 跨领域组合研究 | 仅在两类适配器都能独立验收后，评估跨领域编排、自动回归与多模型协作 | 验证权限隔离、部分失败、幂等、恢复与审计可追溯性。各领域保留独立执行权 |

[RFC-0014](../rfcs/0014-constrained-device-go-runtime/README.md) 的受限设备研究和 [RFC-0015](../rfcs/0015-decision-intelligence-evaluation/README.md) 的决策建议与评估仍处于提案阶段，独立评审，不阻塞 beta。Axrail 保持通用执行边界，私有 Schema、渲染器和仿真器由产品维护。

## Agent 运行时扩展 · 提交评审

[RFC-0017](../rfcs/0017-agent-runtime/README.md) · [#43](https://github.com/Kucell/axrail/issues/43)。沿用上述领域路线，以下是配套能力。v0.2 继续验证现有事务和多轮边界，新增能力不作为 Beta 发布条件。

| 阶段 | 交付候选 | 验收条件 |
|---|---|---|
| v0.3 · A 上下文 | 逐轮授权、按需读取、预算裁剪与来源追踪 | 合成万变量目录验证必选依赖、选区漂移和敏感数据隔离 |
| v0.3 · B 规划与修复 | A 通过后，在 RFC-0016 设计案例中验证受限计划和修复 | 错误重复即停止，审批失效或超出范围时零写入 |
| v0.3 原型 → v0.4 验证 · C 恢复 | 与 A 并行验证持久检查点、单写者及事务回查 | 跨进程中断和双恢复者测试无重复效果，离线第二领域复验 |
| v0.6 · D 运行时接入 | A/B/C 通过后，比较原生 Agent 与一个外部建议生成端 | 相同建议的策略结论一致，外部端不能自行写入或审批 |

上述阶段均待评审。每项单独提交实现与回退证据，不改变现有发布身份和真实 HMI 验收边界。
