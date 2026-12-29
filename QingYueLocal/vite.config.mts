import { defineConfig } from "vite";
import { readFile } from "node:fs/promises";
import { documents } from "./src/containers/settings/aboutSetting/documents";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
  plugins: [
    react(),
    {
      name: "qingyue-preview-notices",
      apply: "serve",
      configureServer(server) {
        // Mirror Gradle assets in live preview without exposing parent directories.
        const paths = new Map(documents.map(([, path]) => {
          const base = path.startsWith("lib/") ? "./public/" :
            ["AGPL-3.0.txt", "UPSTREAM.md"].includes(path) ? "../app/src/main/assets/" : "../";
          return ["/" + path, new URL(base + path, import.meta.url)] as const;
        }));
        server.middlewares.use((req, res, next) => {
          const file = paths.get(req.url || "");
          if (!file) return next();
          readFile(file).then(data => {
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end(data);
          }, next);
        });
      },
    },
    nodePolyfills({
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
    }),
    ...(process.env.ANALYZE
      ? [
          visualizer({
            filename: "build/stats.html",
            gzipSize: true,
            brotliSize: true,
          }),
        ]
      : []),
  ],
  server: {
    port: 3000,
    host: "0.0.0.0",
    strictPort: false,
    warmup: {
      clientFiles: [
        "./src/index.tsx",
        "./src/router/index.tsx",
        "./src/pages/manager/index.tsx",
        "./src/pages/reader/index.tsx",
      ],
    },
  },
  build: {
    outDir: "build",
    assetsDir: "static",
    sourcemap: false,
    target: "chrome130",
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("assets/lib/kookit")) {
            return "kookit";
          }
          if (id.includes("node_modules")) {
            return "vendor";
          }
        },
      },
    },
  },
  json: {
    namedExports: false,
  },
  optimizeDeps: {
    include: [
      "buffer",
      "axios",
      "crypto-js",
      "sse.js",
      "chardet",
      "fflate",
      "js-untar",
      "jszip",
      "mammoth",
      "marked",
      "mhtml2html",
      "rangy/lib/rangy-core.js",
      "rangy/lib/rangy-textrange",
      "underscore",
      "@web-ppt/core",
    ],
    esbuildOptions: {
      target: "chrome130",
    },
  },
}));
