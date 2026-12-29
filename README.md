# 轻阅 QingYue

轻阅是一款面向 Android 的本地电子书阅读器。把手机里的书导入书架，按分组和收藏整理，打开书就能从上次的位置继续阅读。书库和阅读记录保存在设备上，无需注册账号。

[GitHub 仓库](https://github.com/Awei2626/QingYue) · [更新记录](CHANGELOG.md) · [隐私政策](PRIVACY.md) · [开源许可](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)

安装包可在 [GitHub Releases](https://github.com/Awei2626/QingYue/releases) 下载。请核对版本号并选择 APK 附件。自行构建请参考下方说明。

## 使用轻阅

1. 在 Android 8.0 或更高版本的设备上安装 APK。建议使用新版 Android System WebView，网页资源以 Chromium 130 为构建目标。
2. 初次打开书架为空。点击右上角的「＋」选择本地文件。常用格式包括 TXT、EPUB、PDF、MOBI、AZW3、DOCX、FB2、CHM、CBZ 和 CBT。
3. 长按封面可加入收藏、分组、导出、分享或移入回收站。进入「我的 → 完整管理界面」可管理笔记和阅读设置。
4. 打开「我的 → 关于轻阅与开源许可」可离线阅读文档。点击「GitHub 源码」可通过外部应用访问项目仓库。

## 备份与换机

在「我的 → 本地备份」选择私人目录，生成 ZIP 文件。将备份复制到新设备后，在「我的 → 本地恢复」选择该文件。恢复后核对图书、进度和笔记，再清理旧设备。

**备份未加密，且不包含回收站中的书。** 需要保留的书请先移回书架。轻阅没有云端副本，卸载或清除应用数据前请先备份。

## 从源码构建

使用 JDK 21、Android SDK 37、Node.js 24 和随附的 npm。用 Android Studio 打开项目根目录，配置 SDK，选择 app 和设备即可运行。首次构建需要联网下载依赖，Gradle 会在缺少 Vite 时安装前端依赖。

| 目标 | Windows PowerShell | macOS / Linux |
| --- | --- | --- |
| 调试版 | `.\gradlew.bat :app:assembleDebug` | `./gradlew :app:assembleDebug` |
| 正式构建 | `.\gradlew.bat :app:assembleRelease` | `./gradlew :app:assembleRelease` |
| 实时预览 | `.\gradlew.bat :app:livePreview` | `./gradlew :app:livePreview` |

APK 输出到 `app/build/outputs/apk/`。调试版包名为 `org.local.qingyue.debug`，与正式版 `org.local.qingyue` 分开保存数据。实时预览需要连接一台已授权的设备或模拟器，并使用独立的网页来源。

公开源码不含正式签名材料，缺少本机签名时 Release 产物为未签名 APK。个人试用建议安装调试版。自行签名的 APK 无法覆盖使用其他证书签名的装机版本，请勿为了安装而直接卸载已有书库。

### 前端与检查

安卓外壳位于 [app/src](app/src/)，书架和阅读界面位于 [QingYueLocal/src](QingYueLocal/src/)。更新锁文件后在项目根目录执行以下命令。

```sh
cd QingYueLocal
npm ci --legacy-peer-deps --ignore-scripts
npm run typecheck
npm test
npm run licenses:check
```

打包后可在 QingYueLocal 运行 `npm run test:about` 验证随包文档。测试使用 Chrome，可通过 `CHROME_PATH` 指定浏览器路径。升级回归使用 `node androidLocal/test-upgrade.mjs`，需要在项目根目录准备旧版 QingYue-1.0.0.apk，并先生成新版 app-release.apk。测试在临时浏览器环境中使用合成样本。

阅读引擎的安装、重建与校验步骤见[引擎构建说明](third_party/README.md)。普通 Android 构建直接使用随源码提供的引擎模块。

## 来源与许可

轻阅基于 [Koodo Reader](https://github.com/koodo-reader/koodo-reader) 修改，原作者为 App by Troye。项目按 [GNU AGPL 第 3 版](LICENSE) 分发。上游版本与修改记录见 [UPSTREAM.md](UPSTREAM.md)。Kookit、chmlib-ts 及其他组件的版权与许可见[第三方声明](THIRD_PARTY_NOTICES.md)。

发布 APK 时请在同一发布页提供对应版本的完整源码、构建说明和许可信息。
