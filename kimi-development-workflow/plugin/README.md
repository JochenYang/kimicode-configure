# Kimi Development Workflow

这是一个面向日常软件开发的 Kimi Code 工作流插件，包含 9 个 Skill 与 17 个专长子代理，不包含 MCP server、Hook、Command、Node.js 运行时或后台进程。

## 安装

```text
/plugins install <repo-root>\kimi-development-workflow\plugin
/reload
/plugins info kimi-development-workflow
```

## 调用方式

9 个 Skill 都不声明 `type`，类型为默认的 `inline`：模型会按 `description` 在合适的时候自动加载，用户也可以随时手动调用。`grill-me` 只在用户主动要求时用——它的 `description` 以「用户主动要求的」开头并写明不用于没要求被访谈的任务。

```text
/skill:change-plan 为订单模块增加优惠券抵扣功能
```

两条通道同时可用。提交、发布这类需要授权的动作由 Skill 内部约束把关，不依赖调用方式。

## 技能说明

### `grill-me`：逐题需求访谈（用户主动要求时）

用户说「grill me」「拷问我」「把我问清楚」时加载。按决策依赖一次问一题、每题带推荐答案、能从代码库查到的不问，直到对目标、范围、验收与关键取舍达成共识。产出只有一份 `.devflow/<slug>/interview.md`（已查证的事实、共识与决策、验收草案、排除的方案、未决项），不写开发计划；用户要跳过直接开工时推回一次，坚持就放行并标「按最小输入继续」。收口后由 `change-plan` 消费：它按目录找到记录、沿用其 slug、不重问已记的决策。

### `correct`：根治重复错误

用户说「又犯同样的错」「这个问题第二次了」「让它不可能再犯」时加载。从最近的提交、revert 和审查记录里归并出重复出现的错误类别，在能生效的最高一层封死：架构、类型与 lint、测试，文档和 agent 规则放最后。每个新检查都要在真实的旧错误上跑一次并看到失败；在 `AGENTS.md` 或 `REVIEW.md` 里维护「规则 | 由什么强制」的表。产出是仓库里的改动，提交另行授权。

### `change-plan`：编码前规划与计划落地

把功能、重构或复杂修复整理成可执行计划：目标、范围、调用链、风险、验收标准和验证命令。用户已与模型规划好方案时，跳过规划直接落地，补齐缺失的验收与回归面后写入计划文件；有 `grill-me` 访谈记录时先读它，Handoff 用 `Interview:` 字段指回记录。

计划产物分两层：

- 临时 Handoff 写入项目内 `.devflow/<slug>.md`（并把 `.devflow/` 加进 `.gitignore`），作为下游 Skill 的验收依据——不再依赖会话内传递，压缩或换会话都不会丢。
- 行为改动先写验收测试：第一个 Work item 是能验证「完成」的测试（真实流程 / 黑盒 / 属性 / 新旧差分），交用户评审并确认它今天失败后再动实现；测试与检查入口写入计划的 `Frozen checks`，实现阶段不得修改。
- 有明确回归面（影响既有行为、需要回归测试）或用户要求存盘时，同时写持久回归计划 `docs/plans/<slug>.md`：轻量 spec 格式，含 Status（draft/active/done/archived）、Goal/Why、Work items（类目 P0/P1/P2/OPT + 状态流转，唯一进度源，禁止用汇总段代替）、Phases 阶段闸门（无独立状态列，Gate 结论只记 Phase log，且 Gate 行只能由 `test-changed` 写入并附状态自检）、Affected behaviors（added/modified/removed）、Ruled out、Deferred、Test plan 表格、Frozen checks 与写盘前自检，随代码一起提交。审查用五问（主张复核、最小性、新风险、反例、可检查性），可检查性回答写入 Phase log 的 `check-level`。此时 `.devflow/<slug>.md` 用 `Plan:` 字段指向它。
- 阶段审查由 subagent 在独立上下文执行（默认 `reviewer`，涉及安全面加 `guard`），审查记录存 `.devflow/<slug>/review-<阶段>.md`，Phase log 引用该路径。阻塞发现必须带位置、触发条件、预期 vs 实际、可执行验证方式，缺任一项降级为备注；`low` 一个 `reviewer` 审查，`high` 至少两个独立审查（默认 `reviewer` 加 `guard`，或换模型交叉审查）。
- 「派发」一节与各 Skill 的分工段是本插件对派发的明确授权（Kimi 默认不派 subagent，除非用户、`AGENTS.md` 或 skill 要求）：只在能换来读写量、并行或独立性时才派；点、线的改动自己做，面、批先落计划再拆批次派 `builder`，新页面与改版先派 `ux-designer` 出规格，查派 `explore` / `detective`，审派 `reviewer`；每个批次对应一组 Work items（返回后 `[~]`，Gate 与审查后 `[x]`），交接写清目标、验收、范围与已知证据，回收时不凭 Status 放行，续作用 Agent 工具的 `resume`；同时最多 3 个并行 subagent，不派两个会改同一文件的条目，「面」「批」先提案等用户确认。
- 长任务提示词模板：提示词只写要做什么、为什么、不做什么与「Done when」，过程由计划文件和 `scripts/check.sh` 约束。

除这些文件外不修改任何文件。

它与 Kimi 的 Plan mode 互补：Plan mode 控制会话是否直接实施，`change-plan` 规定计划内容应覆盖什么。

### `debug`：系统化调试

按「复现 → 取证 → 可证伪假设 → 验证 → 根因 → 最小修复 → 回归验证」处理 bug、测试失败、构建失败、运行时错误和性能退化。铁律是根因调查完成前不提出修复；流程包含检查近期改动与 `git bisect`、跨层边界日志、反向追数据、对照正常代码、一次一个假设、失败用例先行，以及连续三次修复失败就停下来质疑设计。支持 `diagnose`、`fix`、`verify` 三种意图。细则按需加载 `references/` 下的反向追数据、条件等待和防线补充。

### `test-changed`：当前改动测试

根据未暂存、已暂存和新增文件，选最小但足够的验证范围。优先对照 `.devflow/<slug>.md` 里的 Acceptance criteria；项目有 verify skill（如 `.kimi-code/skills/verify/SKILL.md`）时先按它执行；存在 `docs/plans/<slug>.md` 时逐条执行其中的 Test plan，并把结果列从 `pending` 回写为 `PASS`/`FAIL`（附命令与日期），Gate 通过时追加 Phase log 行并附状态自检证据——这是它允许的两处文件修改。计划含 Phases 时按阶段执行，当前阶段有 FAIL/pending 或 `[~]`/`[?]` 条目时结论必须写「Gate 未过，不得进入下一阶段」。记录命令、退出码、环境与失败摘要，区分产品/测试/环境/flaky，并列出未跑的高风险路径与未满足的验收项。

### `review`：只读代码审查

发现优先、按 P0–P3 排序，每条带 `path:line`、行为影响、证据等级与最小修复。覆盖正确性、回归、公共 API 兼容、安全、并发与数据一致性、性能、测试缺口和可维护性，并对照验收依据检查范围漂移；验收依据含 `Frozen checks` 时核对 diff 是否改动冻结文件（未经用户授权即阻塞）。读取项目级 `REVIEW.md`（存在时）；审查深度按改动风险分级；每条标注 `introduced` / `pre-existing`，纯风格类标 `nit` 不计入阻塞，项目未规定上限时最多报 5 条；三轮未收敛就停止并建议重新审视方案，首轮后只审新增 diff。进入第二轮或高风险时按多轮收敛协议执行：每轮写 `.devflow/<slug>/review-<round>.json`，用 `scripts/review-gate.mjs` 按 8 条闸门判定 `converged` / `needs_user_confirmation` / `stop_max_rounds` / `continue`，并交叉校验 `clean_rounds ≤ round`、基线全部闭合、`new_blocking_count` 与 findings 推导一致；收敛要求连续干净轮、冻结基线、无未闭合条目、结构对比通过。高风险或 UI 改动要求行为证据（探针输出、可重复脚本、截图/录屏、迁移 dry-run），只有测试通过不算证据。结论用四档 verdict：`APPROVE` / `APPROVE_WITH_COMMENTS` / `REQUEST_CHANGES` / `NEEDS_SPECIALIST`，并遵循「改善代码健康即批准，不要求完美」的批准标准。发布前复核每条 finding，无阻塞问题时明确输出 `No blocking findings`。

### `commit-review`：提交前检查

检查改动是否单一职责、是否混入临时文件或敏感信息、是否有命令级测试证据、是否需要拆分提交，并生成分支名与 commit message 提案。验收依据含 `Frozen checks` 时对照本次 diff，改动冻结文件且无用户明确授权时 NOT READY。输出固定包含 `Testing`（命令与退出码）、`Risk`（low/medium/high 与理由）、`How to revert` 三行；认证、支付、密钥、迁移、CI workflow 等敏感路径存在未关闭的安全 finding 时 NOT READY。可用时调用 `git_conventions` 做机器校验；不可用时写明未做机器校验。不执行 `git add`、`git commit` 或 `git push`。

### `release-check`：发布前检查

检查版本一致性、Changelog、类型检查/测试/构建/smoke、发布物完整性、密钥与陈旧产物、配置与迁移、回滚条件，输出 `GO`、`NO-GO` 或 `CONDITIONAL GO` 与最短解除路径。不执行 tag、publish、deploy 或 push。

### `doc-gen`：文档生成

生成或更新 API 文档、CHANGELOG、README、用户文档和迁移指南。API 条目从类型签名/路由/导出符号提取并附 `path:line`；CHANGELOG 按 Keep a Changelog 从提交或 diff 生成，不编造未发生的变更；迁移指南与 `release-check` 的 breaking change 清单对齐；无依据的声明标注 `unverified`。只写文档文件，不改代码逻辑。

## Agents

插件 `agents/` 目录提供 17 个专长子代理，由主 Agent 自动发现并按任务委派，各自带工具权限隔离。Kimi 默认不派 subagent（除非用户、`AGENTS.md` 或 skill 明确要求），所以 `debug`、`test-changed`、`change-plan`、`release-check`、`review` 在该交接的步骤点名角色。

- 只读分析：`explore`（代码定位）、`reviewer`（审查）、`detective`（根因）、`guard`（安全）、`oracle`（反方顾问）、`perf`（性能）、`integrator`（跨层集成一致性）
- 实现：`builder`（通用实现，覆盖服务端、Web 前端、移动端、小程序、AI 应用与桌面端）、`dba`（数据库与迁移）、`ops`（部署运维）
- 测试：`tester`（TDD 与测试补齐）
- 设计：`ux-designer`（网站、App、小程序、桌面客户端与游戏界面的 UX/UI 规格）
- 游戏设计：`game-designer`（玩法与 GDD）、`combat-designer`（战斗系统）、`level-designer`（关卡设计）、`art-director`（美术方向）、`playtest-analyst`（试玩分析）

工具权限按职责隔离：

| 类别 | 权限 |
|---|---|
| `explore`、`oracle` | 不给 Bash、Write、Edit |
| `reviewer`、`guard`、`detective`、`integrator` | 可跑只读 Bash，不给 Write、Edit；范围以各 agent 的「命令约束」为准（`reviewer`、`guard`：git status/diff 与类型检查，`reviewer` 另可跑相关测试，`guard` 另可跑依赖审计；`detective` 另可跑不改仓库的最小复现命令；`integrator` 只跑类型检查与契约 lint） |
| `perf` | 可运行命令做基准测量，但不给 Write、Edit |
| `dba` | 不给 Bash，只写迁移脚本 |
| `builder`、`ops`、`tester`、`playtest-analyst` | 完整读写与命令权限 |
| `ux-designer` 与游戏设计：`game-designer`、`combat-designer`、`level-designer`、`art-director` | 禁 Bash，允许 Write、Edit 产出设计文档 |

需要 `WebSearch` 的 agent：`reviewer`、`guard`、`oracle`、`ux-designer`、`game-designer`、`art-director`。

agent 默认不声明 `model_preference`：启用 `KIMI_CODE_EXPERIMENTAL_SECONDARY_MODEL` 并配置 `[secondary_model].model` 时，子代理自动走次级模型（主模型留给主会话做规划与决策）；不启用时继承主模型。需强推理的 agent（如 `oracle`）可单独声明 `model_preference: primary` 保留主模型。

## 常用示例

```text
/skill:change-plan 为订单模块增加优惠券抵扣功能
/skill:debug fix 用户并发登录时偶尔丢失 session
/skill:test-changed
/skill:review staged
/skill:commit-review
/skill:release-check v0.3.0
/skill:doc-gen 给订单模块生成 API 文档
```

## 推荐生命周期

```text
grill-me（可选）→ change-plan → 实现 → test-changed → review → commit-review → release-check → doc-gen
```

- `grill-me` 只在用户主动要求时进入：产出 `.devflow/<slug>/interview.md`，`change-plan` 按目录找到它、沿用 slug、不重问已记的决策，Handoff 用 `Interview:` 字段指回记录。
- `correct` 按需进入：同一类错误或审查意见出现第二次时，把修正做成仓库里的架构、类型、lint 或测试约束，而不是再补一段提醒。
- `change-plan` 把 Handoff 写入项目内 `.devflow/<slug>.md`；有回归面的任务同时写持久计划 `docs/plans/<slug>.md`（随代码提交），Handoff 用 `Plan:` 字段指向它。下游 Skill 按以下顺序找验收依据：`.devflow/<slug>.md`（有 `Plan:` 指针时以持久计划为准）→ `docs/plans/` 下 Status 为 draft/active 的相关计划 → 用户在本轮明确写下的范围 → 从 diff 重建（缺的字段标 `unknown`）→ `unavailable`。都没有时，不得声称与计划一致。
- `.devflow/` 应加入 `.gitignore`；`docs/plans/` 不加，计划文件随对应改动一起提交。
- 持久计划的 Status 生命周期：`draft`（落盘未动工）→ `active`（实现中）→ `done`（Work items 全部落定且 Test plan 全部有通过证据，提交时标）→ `archived`（历史保留）。Work items 按类目分批进 Phases，任何条目处于 `[~]`/`[?]` 时不得进入下一阶段。
- 每个 Skill 在结案前做一次自查：命令绿了不等于验收满足（要逐条对应）、看起来合理不算证据、用户说测过了只是口述。
- `commit-review` 在可用时调用 `git_conventions`（`kimi-engineering-tools` 插件 MCP）；未安装或未启用时降级为按 `AGENTS.md` 人工检查。
- `release-check` 只给放行结论，不执行发布。
- `doc-gen` 在发布后或独立触发，生成或更新文档，不改代码逻辑。

## 共同约束

所有 Skill 使用前都会读取适用的 `AGENTS.md`，并遵循更具体的项目规则：

- 保留用户已有的无关改动。
- 没有执行证据时不宣称完成。
- 未经明确授权不提交、推送、发布、合并或执行破坏性清理。
