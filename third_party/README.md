# 重建轻阅阅读引擎

本目录保留构建所需的源码、类型声明、许可、配置和锁文件。未引入上游测试样书、仓库元数据、示例二进制或独立应用。上游版本、作者与许可见[第三方声明](../THIRD_PARTY_NOTICES.md)。

## 构建与校验

使用 Node.js 24 和 npm，在项目根目录运行下列命令。首次安装需要联网，安装命令通过 npm 调用 Yarn Classic 1.22.22。

~~~sh
cd QingYueLocal
npm run install:engine
npm run check:engine
~~~

校验命令先编译 chmlib-ts，再以本地链接把它编入 Kookit。Rollup 仅输出 ES 模块，保留上游开发构建的压缩选项。校验只比较生成文件与轻阅预编译模块的 SHA-256，不覆盖预编译模块。

修改引擎或更换 CHM 实现后，在 QingYueLocal 中运行以下命令。替代库应保持相同导出接口。若依赖或锁文件发生变化，先重新安装依赖。

~~~sh
npm run build:engine
npm run check:engine
cd ..
./gradlew :app:assembleDebug
~~~

Windows 下最后一步使用 Gradle 包装器 gradlew.bat。生成的调试应用使用独立包名和调试签名。预编译模块位于 QingYueLocal/src/assets/lib/kookit.min.js，只有 build:engine 会更新它。普通 Android Studio 构建直接使用该模块。发布前需重新校验并把源码和对应产物一同纳入版本管理。

## 来源核验

Kookit 基线提交 8042c893792c4f8769171de196416db07e0619ba。未修改的源码按上游开发模式构建，LF 产物的 Git blob 为 ebdc80941edc2e7eca725bd202add7fbfa7d50b0，与最初引入的文件一致。当前轻阅源码移除了 RAR、7Z、CBR、CB7 解析和解压分支，仅保留 ZIP 与 TAR 漫画处理。旧漫画文件和位置仍可备份。

chmlib-ts 基线提交 bf87e7f697c2c713c04a3512bbcb8ce3a28d1d2d。其 13 个 JavaScript 输出与 0.3.0 发布包逐个核对一致。此库使用独立许可证，详见 chmlib-ts/COPYING。
