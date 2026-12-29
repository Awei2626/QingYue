// QingYue, 2026-12-28: single portable ES build for Android WebView.
import resolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import typescript from "@rollup/plugin-typescript";
import terser from "@rollup/plugin-terser";
import json from "@rollup/plugin-json";
import path from "path";
const keepMagicComments = /webpackIgnore|@vite-ignore/;
// chmlib-ts 的 Node.js 文件读取器使用动态 import('fs/promises')，
// 浏览器/移动端构建不会调用，stub 掉避免 unresolved dependency 警告
const stubFsPromises = () => ({
  name: "stub-fs-promises",
  resolveId(source) {
    if (source === "fs/promises") {
      return { id: "\0stub:fs/promises", moduleSideEffects: false };
    }
    return null;
  },
  load(id) {
    if (id === "\0stub:fs/promises") {
      return "export default {};";
    }
    return null;
  },
});
const desktopExternal = [
  "mammoth",
  "jszip",
  "underscore",
  "marked",
  "mhtml2html",
  "js-untar",
  "fflate",
  "rangy/lib/rangy-core.js",
  "rangy/lib/rangy-textrange",
  "chardet",
  // chmlib-ts 不做 external：其 Node 文件读取器通过动态 import('fs/promises')
  // 读文件，宿主 vite（vite-plugin-node-polyfills → node-stdlib-browser）无法
  // shim 该导入导致构建报错，仍由本构建 stubFsPromises 后打进产物
  "@web-ppt/core",
];
export default [
  {
    input: "src/index.ts",
    output: [
      {
        name: "Kookit",
        file: path.resolve("dist/kookit.min.js"),
        format: "es",
        // 宿主以单文件方式加载 assets/lib 下的产物，禁止 rollup 拆分 chunk
        inlineDynamicImports: true,
      },
    ],
    plugins: [
      stubFsPromises(),
      resolve({ browser: true }),
      commonjs({
        include: [/node_modules/],
      }),
      json(),
      typescript({
        tsconfig: "./tsconfig.json",
        // rollup 产物不需要 .d.ts（类型由 build:types 脚本单独生成），
        // 避免向宿主项目输出目录写入一堆声明文件
        declaration: false,
      }),
      // Match upstream watch output without starting a watcher.
      terser({compress: false, mangle: false, format: {comments: keepMagicComments}}),
    ],

    external: desktopExternal,
  },
];
