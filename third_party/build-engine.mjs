import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const chm = join(root, "chmlib-ts");
const engine = join(root, "kookit");
const output = join(engine, "dist/kookit.min.js");
const target = join(root, "../QingYueLocal/src/assets/lib/kookit.min.js");
const sha = file => createHash("sha256").update(readFileSync(file)).digest("hex");

if (realpathSync(join(engine, "node_modules/chmlib-ts")) !== realpathSync(chm)) {
  throw new Error("Expected local chmlib-ts. Run npm run install:engine first.");
}
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc"], {cwd: chm, stdio: "inherit"});
execFileSync(process.execPath, ["node_modules/rollup/dist/bin/rollup", "-c"], {
  cwd: engine, stdio: "inherit"
});
const hash = sha(output);
if (!process.argv.includes("--check")) copyFileSync(output, target);
if (hash !== sha(target)) throw new Error("Engine differs. Run npm run build:engine.");
console.log("Kookit SHA-256", hash);
