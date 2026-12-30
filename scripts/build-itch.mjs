// Builds the itch.io version and packs it: npm run build:itch  ->  dist/hiitdaslots-itch-<date>-<commit>.zip
// Needs the `zip` command. Limits checked: https://itch.io/docs/creators/html5
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist/itch");
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

run(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build", "--mode", "itch"]);

// Files in public/ that the app never loads. Fails if one is renamed, so this list stays true.
for (const unused of [
  "images/arcade-bg.backup.png",
  "images/slot-machine.png",
  "sounds/main.webm",
  "sounds/SOUND_PROFILE.md",
]) fs.rmSync(path.join(out, unused));

const files = fs.readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => path.join(e.parentPath, e.name));
const problems = [];
let total = 0;
for (const file of files) {
  const name = path.relative(out, file), { size } = fs.statSync(file);
  total += size;
  if (size > 200e6) problems.push(`${name} is over 200 MB`);
  if (name.length > 240) problems.push(`${name} has too long a path`);
  if (/\.(map|pem|key|md)$|(^|\/)\.env/.test(name)) problems.push(`${name} should not ship`);
  if (/\.(html|css|js)$/.test(name)) {
    const text = fs.readFileSync(file, "utf8");
    if (/["'`(]\/(assets|images|sounds|hiitdaslots)\//.test(text)) problems.push(`${name} has a path starting with /`);
  }
}
if (!fs.existsSync(path.join(out, "index.html"))) problems.push("no index.html at the top level");
if (files.length > 1000) problems.push(`${files.length} files, over 1,000`);
if (total > 500e6) problems.push("over 500 MB unzipped");
if (problems.length) {
  console.error("NOT PACKED:\n  " + problems.join("\n  "));
  process.exit(1);
}

const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const zip = path.join(root, "dist", `hiitdaslots-itch-${new Date().toISOString().slice(0, 10)}-${commit}.zip`);
fs.rmSync(zip, { force: true });
run("zip", ["-qrX", zip, "."], out);
console.log(`${path.relative(root, zip)}: ${(fs.statSync(zip).size / 1e6).toFixed(1)} MB, ${files.length} files`);
