import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Lists the built files in sw.js so the whole app is saved for offline use, with a version that changes
// whenever any file does.
function offlineFiles() {
  let out;
  return {
    name: "overload-offline-files",
    apply: "build",
    configResolved(config) { out = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const sw = join(out, "sw.js");
      if (!existsSync(sw)) return;
      const files = readdirSync(out, { recursive: true })
        .filter((f) => f !== "sw.js" && !/(^|\/)\./.test(f) && statSync(join(out, f)).isFile()).sort();
      const source = readFileSync(sw, "utf8");
      const hash = createHash("sha256").update(source);
      files.forEach((f) => hash.update(f).update(readFileSync(join(out, f))));
      const entry = readFileSync(join(out, "index.html"), "utf8").match(/assets\/[^"]+/g) || [];
      const fill = { VERSION: hash.digest("hex").slice(0, 12), FILES: files.map((f) => (f === "index.html" ? "./" : f)), ENTRY: entry };
      writeFileSync(sw, Object.entries(fill).reduce((s, [k, v]) => s.replace(new RegExp(`^const ${k} = .*;$`, "m"), `const ${k} = ${JSON.stringify(v)};`), source));
    },
  };
}

// Relative paths, so the app works at a site's root or in a folder such as /overload-app/.
export default defineConfig({ base: "./", plugins: [react(), offlineFiles()] });
