import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";

const port = Number(process.env.PORT) || 5173;

/** Ships the license text of every bundled package, as most of their licenses ask. */
function thirdPartyNotices(): Plugin {
  return {
    name: "third-party-notices",
    generateBundle(_options, bundle) {
      const dirs = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        for (const id of Object.keys(chunk.modules)) {
          const dir = id.match(/^.*\/node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0];
          if (dir) dirs.add(dir.replace(/^\0/, ""));
        }
      }
      const notices = [...dirs].sort().map((dir) => {
        const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
        const file = fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
        const text = file ? fs.readFileSync(path.join(dir, file), "utf8").trim() : `License: ${pkg.license}`;
        return `${pkg.name} ${pkg.version}\n\n${text}`;
      });
      this.emitFile({
        type: "asset",
        fileName: "THIRD-PARTY-LICENSES.txt",
        source: notices.join(`\n\n${"-".repeat(72)}\n\n`) + "\n",
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  // `vite build --mode itch` makes the itch.io ZIP contents (see scripts/build-itch.mjs).
  const isItch = mode === "itch";
  const base = isItch
    ? "./"
    : (process.env.VITE_BASE_URL ??
      (command === "build" ? "/hiitdaslots/" : "/"));

  return {
    base,
    plugins: [react(), tailwindcss(), ...(isItch ? [thirdPartyNotices()] : [])],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "src"),
      },
      dedupe: ["react", "react-dom"],
    },
    root: path.resolve(import.meta.dirname),
    build: {
      outDir: path.resolve(import.meta.dirname, isItch ? "dist/itch" : "dist/public"),
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (id.includes("react-dom") || id.includes(`${path.sep}react${path.sep}`)) {
              return "react-vendor";
            }
            if (id.includes("@dnd-kit")) {
              return "dnd-vendor";
            }
            if (id.includes("@radix-ui") || id.includes("lucide-react")) {
              return "ui-vendor";
            }
          },
        },
      },
    },
    server: {
      port,
      host: "0.0.0.0",
      allowedHosts: true,
      fs: {
        strict: true,
        deny: ["**/.*"],
      },
    },
    preview: {
      port,
      host: "0.0.0.0",
      allowedHosts: true,
    },
  };
});
