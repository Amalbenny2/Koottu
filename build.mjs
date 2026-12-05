// npm run build  →  dist/ is a static site you can put on any HTTPS host.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
fs.mkdirSync("dist", { recursive: true });
for (const f of fs.readdirSync("public")) fs.copyFileSync("public/" + f, "dist/" + f);
await esbuild.build({ entryPoints: ["src/main.tsx"], bundle: true, minify: true, format: "iife", target: "es2020", outfile: "dist/app.js",
  define: { "process.env.NODE_ENV": '"production"' }, nodePaths: (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean), logLevel: "warning" });
fs.copyFileSync("src/styles.css", "dist/app.css");
const stamp = Date.now().toString(36);
fs.writeFileSync("dist/sw.js", fs.readFileSync("public/sw.js", "utf8").replace("__BUILD__", stamp));
console.log("built dist/", stamp);
