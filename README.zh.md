# Kimi Code 个人配置与本地插件

本仓库是一套基于 Kimi Code 原生 `AGENTS.md`、Plugin、Skill 和 MCP 机制自主设计并实现的个人配置与本地插件集合。

## 仓库结构

```text
<repo-root>/
├── kimi-personal-rules/          # 全局常驻规则、hooks 与按需加载的参考 Skill
├── kimi-engineering-tools/       # 自包含工程工具 MCP 插件
├── kimi-mcp-connectors/          # Context7、Exa、LoreWiki MCP 连接器
└── kimi-development-workflow/    # 日常开发流程 Skills 插件
```

`<repo-root>` 表示本仓库克隆后的绝对路径，可以位于任意磁盘或目录，不依赖固定盘符。

## 组件说明

### 个人全局规则

由两部分配合：`AGENTS.md` 在每轮 prompt 构建时注入，`agent-rules-reference` Skill 只在模型判断相关时才加载详版。

源文件：

```text
<repo-root>\kimi-personal-rules\AGENTS.md
<repo-root>\kimi-personal-rules\skills\agent-rules-reference\
```

同步到 Kimi Code 用户目录：

```powershell
Copy-Item -LiteralPath "<repo-root>\kimi-personal-rules\AGENTS.md" `
  -Destination "$HOME\.kimi-code\AGENTS.md" -Force

Copy-Item -LiteralPath "<repo-root>\kimi-personal-rules\skills\agent-rules-reference" `
  -Destination "$HOME\.agents\skills\" -Recurse -Force
```

工作流用到的 hooks 与权限规则也放在同一目录：

```text
<repo-root>\kimi-personal-rules\hooks\block-dangerous-bash.mjs   # PreToolUse Bash 护栏
<repo-root>\kimi-personal-rules\hooks\on-stop.mjs                # Stop hook：运行 scripts/check.sh
<repo-root>\kimi-personal-rules\config.snippet.toml              # 供 ~/.kimi-code/config.toml 合并的 [[hooks]] + [[permission.rules]]
```

同步 hook 脚本：

```powershell
Copy-Item -LiteralPath "<repo-root>\kimi-personal-rules\hooks\*" `
  -Destination "$HOME\.kimi-code\hooks\" -Force
```

`config.snippet.toml` 按段合并进用户 `config.toml`（不要整文件覆盖，里面有 provider API 密钥），合并后用 `kimi doctor` 校验。Kimi Code 的 hook 定义只支持用户级；仓库自己的检查留在仓库的 `scripts/check.sh` 里，由 `on-stop.mjs` 在工作区有改动时执行。

`AGENTS.md` 只保留每轮都必须生效的条款：身份与语言、高风险清单与审查触发、子智能体派发阈值、最小正确范围、证据要求、安全边界、界面验收路由、Git 规范与审查流程指针。Skill 承载只在做特定一件事时才需要的详版：证据等级 L1–L4、交付前检查项、子智能体能力边界、界面验收清单。

不要给该 Skill 声明 `type: flow`。`flow` 类型的 Skill 只能手动 `/skill:<名称>` 调用，不会按 description 自动加载。

更新规则或 Skill 后，建议开启新的 Kimi Code 会话。

### 工程工具插件

可安装目录：

```text
<repo-root>\kimi-engineering-tools\plugin
```

安装：

```text
/plugins install <repo-root>\kimi-engineering-tools\plugin
/reload
/plugins info kimi-engineering-tools
```

自包含 MCP bundle 提供：

- `git_conventions`：校验分支名、commit message 和 commit body。

普通用户不需要执行 `npm install`。仓库提交的 `plugin/bin/server.mjs` 已包含 JavaScript 运行时依赖。运行环境需要 PATH 中存在 Node.js 20 或更高版本。

维护者验证：

```powershell
Set-Location "<repo-root>\kimi-engineering-tools"
npm ci
npm test
```

### MCP 连接器插件

可安装目录：

```text
<repo-root>\kimi-mcp-connectors
```

安装：

```text
/plugins install <repo-root>\kimi-mcp-connectors
/reload
/plugins info kimi-mcp-connectors
```

声明的 MCP server：

- `context7`：通过 `npx` 查询技术文档。
- `exa`：远程 HTTP 搜索服务。
- `lorewiki`：通过 LoreWiki CLI 访问本地知识库。

运行条件取决于具体连接器：Context7 需要 Node.js、npm 和网络；Exa 需要网络；LoreWiki 需要提前安装并位于 PATH 中。

### 开发工作流插件

可安装目录：

```text
<repo-root>\kimi-development-workflow\plugin
```

安装：

```text
/plugins install <repo-root>\kimi-development-workflow\plugin
/reload
/plugins info kimi-development-workflow
```

该插件包含 9 个 Skill 与 17 个专长子代理，不包含 MCP server、Hook、Command、Node.js 运行时或后台进程。Skill 不声明 `type`，即默认的 `inline`：模型在相关时按 `description` 自动加载，你也可以随时用 `/skill:<name>` 手动调用：

- `/skill:grill-me`：在你明确要求时逐题访谈需求，记录决策供 `change-plan` 消费。
- `/skill:correct`：把 agent 反复犯的同一类错误改成架构、类型、lint 或测试层面的约束，让仓库里不可能再犯。
- `/skill:change-plan`：将明确的开发目标转换为可执行、可验证的实施计划。
- `/skill:debug`：复现、隔离、验证假设、最小修复并回归验证。
- `/skill:test-changed`：为当前改动选择并运行最小有效验证范围。
- `/skill:review`：执行只读、发现优先、附文件和行号的代码审查。
- `/skill:commit-review`：检查提交准备状态并生成符合规范的分支和提交信息提案。
- `/skill:release-check`：检查发布准备状态，但不创建 tag、不发布、不部署、不推送。
- `/skill:doc-gen`：从代码生成或更新 API 文档、CHANGELOG、README、用户文档和迁移指南，每条声明回指 `file:line`。

`change-plan` 与 Plan mode 互补：Plan mode 控制会话交互和需求澄清，Skill 负责规定工程计划中的范围、风险、验收标准和验证步骤。方案已与模型规划好时跳过规划直接落地。Handoff 写入项目内 `.devflow/<slug>.md`；行为改动的第一个 Work item 是验收测试（交用户评审并确认当天失败后再动实现），测试与检查入口写入 `Frozen checks` 不得在实现阶段修改；有回归面的改动同时写可提交的持久计划 `docs/plans/<slug>.md`（轻量 spec，含 Status、分类目 Work items、阶段闸门、Affected behaviors、Test plan 表格、Frozen checks），供下游 Skill 读取，不再依赖会话内上下文。长任务提示词只写目标、范围与「Done when」，过程由计划文件和 `scripts/check.sh` 约束。

`change-plan` 的「派发」一节与各 Skill 的分工段是本插件对派发的明确授权（Kimi 默认不派子代理，除非用户、`AGENTS.md` 或 skill 要求）：只在能换来读写量、并行或独立性时才派；点、线的改动主 Agent 自己做，面、批先落计划再拆成互不重叠的批次派 `builder`，新页面与改版先派 `ux-designer` 出规格；`debug`、`test-changed`、`release-check`、`review` 在该交接的步骤点名角色；续作用 `resume` id 续用同一个子代理，不重开；同时最多 3 个并行 subagent，不派两个会改同一文件的条目，「面」「批」先提案等确认。

## 更新本地插件

Kimi Code 会把本地安装的插件复制到：

```text
~/.kimi-code/plugins/managed/<plugin-id>
```

修改插件源码目录后，需要重新安装并 reload：

```text
/plugins install <插件绝对路径>
/reload
```

Windows 上运行中的 stdio MCP 进程可能暂时锁定文件。如果重装时报 `EBUSY`，先禁用插件并 reload 后重试；若 managed 目录仍被占用，再退出 Kimi Code 后重新安装。

## 禁用与移除

```text
/plugins disable <plugin-id>
/reload
```

```text
/plugins remove <plugin-id>
/reload
```

移除安装记录不会删除本仓库中的源码文件。

## 安全说明

- 不提交 API key、Token、密码、私钥、Cookie、Session、`.env` 或生产凭据。
- 凭据应保存在环境变量或 secret manager 中。
- 将 MCP 的本地命令执行和本地数据访问视为受信扩展能力。
- 项目专用 MCP 应放在项目的 `.kimi-code/mcp.json`，不要把所有服务都加入全局插件。
