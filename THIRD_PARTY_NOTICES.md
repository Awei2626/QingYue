# 轻阅第三方声明 · 阅读引擎、网页静态资源与 npm 依赖

轻阅基于 [Koodo Reader](https://github.com/koodo-reader/koodo-reader/tree/14011fb37626f96a184bb35a9a672e881bacf3e0) 修改。原作者 App by Troye。轻阅及其对阅读引擎的修改按 GNU AGPL 第 3 版分发，详见 [LICENSE](LICENSE)。各组件保留其原有许可和作者声明。APK 内含 AGPL-3.0.txt 和下列许可文本。

## 引擎及内嵌代码

- [Kookit 1.0.4](https://github.com/koodo-reader/kookit/tree/8042c893792c4f8769171de196416db07e0619ba)，上游声明 AGPL-3.0-or-later。[源码及构建配置](third_party/kookit/) · [许可证](third_party/kookit/LICENSE)。轻阅于 2026-12-28 精简漫画解压功能，改为只构建 WebView 使用的 ES 模块，并使用本地 CHM 源码。
- [chmlib-ts 0.3.0](https://github.com/dmihal/chmlib-ts/tree/bf87e7f697c2c713c04a3512bbcb8ce3a28d1d2d)，GNU LGPL 第 2.1 版。轻阅使用该库读取 CHM，保留原始 TypeScript 实现。原始 chmlib 作者 Jed Wing，LZX 部分来自 Stuart Caie 的 cabextract。[作者](third_party/chmlib-ts/AUTHORS) · [许可全文](third_party/chmlib-ts/COPYING) · [源码](third_party/chmlib-ts/src/)。可修改或替换该库并按[重建说明](third_party/README.md)重新链接，允许为调试此类修改进行逆向工程。
- [docjs](https://github.com/flyfish-dev/docjs) 的 DOC 处理代码，Copyright (c) 2026 msdoc-viewer contributors。[MIT 许可](third_party/kookit/src/libs/doc/LICENSE)。
- [rtf.js](https://github.com/tbluemel/rtf.js) 的 RTF、EMF、WMF 及 SVG 代码，Copyright (c) 2015–2018 Thomas Bluemel，Copyright (c) 2018 Tom Zoehner。[MIT 许可](third_party/kookit/src/libs/rtf/LICENSE)。

## 由轻阅前端提供的引擎依赖

[版本、版权和许可原文](third_party/ENGINE_DEPENDENCIES.txt)覆盖 Rollup 配置中交给宿主提供的 10 个包。JSZip 采用 MIT 选项。

2026-12-29，轻阅从 Kookit 和前端移除 OFD 渲染及导入功能，旧书库中此类文件和阅读记录仍可备份和恢复。

## 网页静态资源

[静态资源许可原文和版本说明](third_party/WEBVIEW_LICENSES.txt)包含 Fabric.js、Highlight.js、SQL.js、@cantoo/pdf-lib、html2canvas、PDF.js、Han.css、Heti、Tufte CSS、Typebase CSS、Typo.css、Vex.js（含 vex-dialog）和 Kookit CSS。PDF 字体与字符映射的许可保留在 lib/pdfjs 下。Kookit CSS 沿用项目根目录的 AGPL 许可。APK 中可在 assets/third_party 下查看清单。

2026-12-28，轻阅移除三个内置文字识别组件及其加载和设置入口，调整 PDF 阅读引擎默认值。

### 随网页资源分发的 WebAssembly 组件

以下组件从上游网页资源目录引入，独立于前端 npm 锁文件。APK 中的原文位于 assets/lib 对应子目录。

- 本地词典语音使用 [@enaium/speex-kmp 1.2.1-1](https://www.npmjs.com/package/@enaium/speex-kmp/v/1.2.1-1) 的 speex_wasm.wasm，文件改名为 speex.wasm。保留 [Enaium 的 MIT 许可与 Speex、SpeexDSP 的 BSD 声明](QingYueLocal/public/lib/speex/LICENSE.txt)。
- CAJ 转换使用 [caj2pdf-rust 0.6.1](https://github.com/rwv/caj2pdf-rust/tree/v0.6.1) 的浏览器适配代码与 caj2pdf_wasm.wasm。见 [MIT 许可](QingYueLocal/public/lib/caj2pdf-rust/LICENSE)及 [Rust 依赖与标准库许可](QingYueLocal/public/lib/caj2pdf-rust/THIRD_PARTY_LICENSES.txt)。两个组件的 WASM 均与所列 npm 版本逐字节一致，校验值见随附声明。

### 上游图片来源

[Koodo Reader 原始图片目录](https://github.com/koodo-reader/koodo-reader/tree/14011fb37626f96a184bb35a9a672e881bacf3e0/src/assets/images) 中的 cover.png 用于默认封面，dark-gradient-left.png 与 dark-gradient-right.png 用于页面阴影，empty-light.svg 与 empty-dark.svg 用于空白状态。这五份文件保留上游内容，沿用项目的上游署名及 AGPL 声明。

## 前端 npm 依赖

[运行依赖与内嵌代码许可](third_party/NPM_LICENSES.txt) 随 APK 放入 assets/third_party。清单根据 Vite 构建中实际输出代码的模块生成，并补入预打包代码和转导出依赖的声明。补充条目的版本取自锁文件，部分内嵌代码没有独立版本号。

部分 npm 包只在 README 或元数据中声明授权。清单保留 README 的授权段落，并标明[补充原文](third_party/npm-sources/)的上游来源。dingbat-to-unicode 1.0.1 声明 BSD-2-Clause，许可文本取自上游 js-1.0.2。react-property 依照上游说明补入 React 的 MIT 声明。html-parse-stringify 和 w3c-xmlserializer 使用上游后补的 MIT 文本。这些补充不改变实际依赖版本。

[仓库附录](third_party/NPM_OTHER_LICENSES.txt) 列出锁文件中的其余依赖，包括工具与可选平台包。可选的 @napi-rs/lzma-linux-x64-gnu 未随 APK 分发，上游未找到独立许可文件，附录仅记录其 MIT 声明和源码地址。

在 QingYueLocal 中执行 `npm ci` 后，用 `npm run licenses` 更新两份清单，用 `npm run licenses:check` 核对。升级预打包依赖时需复核内嵌代码与补充原文。安卓原生依赖需单独核查。对外提供 APK 时，请在同一发布页提供该版本的完整项目源码及构建说明。
