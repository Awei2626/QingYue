## 轻阅 Android

- 修改前明确需求和验收方式，尽量缩小改动范围，避免无关重构。
- 本目录是 Android WebView 前端。书架和阅读界面位于 src/pages，存储适配位于 src/qingyue。
- 保留应用标识、签名、WebView 来源、旧存储键及备份格式。签名材料仅存本地。
- 不直接阅读或编辑 src/assets/lib 中的压缩库。引擎变更应在对应源码仓库构建并核对版本。
- 修改后运行 npm run typecheck 和相关测试。涉及存储时使用 androidLocal/test-upgrade.mjs 对照升级前后的安装包。
