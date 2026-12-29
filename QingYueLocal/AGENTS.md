## ⛔ 每次会话必须加载 karpathy-guidelines skill（硬性规则）

**任何一次会话开始时，在动代码之前，必须先读取并遵守 `karpathy-guidelines` skill。**

- 从本机技能目录读取 `karpathy-guidelines/SKILL.md`，也可用 `/skill:karpathy-guidelines` 加载。
- 触发条件：本仓库内**所有**写代码、改代码、审阅/重构代码的任务，包括看起来“只是改一行”的小改动
- 加载后按其四条准则执行：先想再写（显式说明假设、有歧义就问）、最简单方案（不做投机性设计）、外科手术式改动（只碰必须碰的行）、给出可验证的成功标准
- 例外：纯问答、纯信息查询、纯命令执行（如 `ls`、`git status`）可不加载；但只要涉及产出或修改代码就必须加载

## 轻阅 Android

- 本目录是 Android WebView 前端。书架和阅读界面位于 src/pages，存储适配位于 src/qingyue。
- 保留应用标识、签名、WebView 来源、旧存储键及备份格式。签名材料仅存本地。
- 不直接阅读或编辑 src/assets/lib 中的压缩库。引擎变更应在对应源码仓库构建并核对版本。
- 修改后运行 npm run typecheck 和相关测试。涉及存储时使用 androidLocal/test-upgrade.mjs 对照升级前后的安装包。
