// Runs the itch.io build the way itch.io shows it: in a frame of another site's page.
// Usage: npm run build:itch && npm run test:itch     (needs Playwright with Chromium)
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const root = path.resolve(import.meta.dirname, "../dist/itch");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".mp3": "audio/mpeg", ".webm": "audio/webm" };
const listen = (s) => new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s.address().port)));
const files = http.createServer((q, r) => {
  const name = decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/^\/html\/123\//, "");
  const f = path.join(root, name);
  if (!q.url.startsWith("/html/123/") || !f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile())
    return r.writeHead(403).end(); // itch.io answers 403, not 404
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
// localhost and 127.0.0.1 count as two sites, like itch.io and its file domain.
const app = `http://localhost:${await listen(files)}/html/123/index.html`;
const store = http.createServer((q, r) => {
  const size = q.url === "/phone" ? "width:100vw;height:100vh" : "width:960px;height:720px";
  r.writeHead(200, { "Content-Type": "text/html" });
  r.end(`<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="margin:0"><iframe src="${app}" style="border:0;${size}" allow="autoplay; fullscreen *"></iframe>`);
});
const page = `http://127.0.0.1:${await listen(store)}`;
const browser = await chromium.launch();

async function check(name, route, options) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(12_000);
  await context.clock.install(); // lets the test skip through rest periods
  await context.route(/youtube\.com/, (r) => r.fulfill({ contentType: "text/html", body: "demo" }));
  const tab = await context.newPage(), errors = [];
  tab.on("pageerror", (e) => errors.push(String(e)));
  context.on("response", (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await tab.goto(page + route);
  const f = tab.frameLocator("iframe");
  const button = (label) => f.getByRole("button", { name: label }).first();
  await button("INSERT COIN TO PLAY").waitFor({ timeout: 30_000 });

  if (name === "computer") {
    // Removing a filled circuit asks first. window.confirm would be blocked in this frame.
    await button("Builder").click();
    await f.getByRole("heading", { name: "Workout Builder" }).waitFor();
    const from = await f.locator("[data-rolodex-card]").filter({ hasText: "Air Squat" }).first().boundingBox();
    const to = await f.getByText("Drop exercises here").first().boundingBox();
    await tab.mouse.move(from.x + from.width / 3, from.y + from.height / 2);
    await tab.mouse.down();
    await tab.mouse.move(to.x + 20, to.y + 5, { steps: 12 });
    await tab.mouse.up();
    await button(/add circuit/i).click();
    const remove = f.getByRole("button", { name: "Remove", exact: true });
    const before = await remove.count();
    await remove.first().click();
    await f.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    assert.equal(await remove.count(), before, "Cancel keeps the circuit");
    await remove.first().click();
    await f.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await f.getByRole("alertdialog").waitFor({ state: "detached" });
    assert.ok((await remove.count()) < before, "Remove removes it");
    await button("Back").click();
  }

  // Setup, spin, run a whole workout, then find it in History after a reload.
  await button("INSERT COIN TO PLAY").click();
  await button("Time Attack").click();
  await button(/^next/i).click();
  await button(/^next/i).click();
  await button("Generate Workout").click();
  await button("START WORKOUT").click({ timeout: 20_000 });
  const [demo] = await Promise.all([context.waitForEvent("page"), button("Demo").click()]);
  await demo.waitForLoadState();
  assert.match(demo.url(), /^https:\/\/www\.youtube\.com\//, "Demo opens YouTube directly");
  await demo.close();
  assert.equal(await f.getByText(/Circuit 1 of/).count(), 1, "the workout is still open behind the demo");
  const skip = f.locator("button:has(svg.lucide-fast-forward)");
  for (let i = 0; i < 200 && !(await button("CLAIM REWARD").isVisible()); i++) {
    if (await skip.isVisible()) await skip.click(); else await context.clock.runFor(5_000);
  }
  await button("CLAIM REWARD").click();
  await tab.reload();
  await button("History").click({ timeout: 30_000 });
  await f.getByText(/, 20\d\d/).first().waitFor();

  assert.deepEqual(errors, []);
  console.log("PASS", name);
  await context.close();
}

await Promise.all([
  check("computer", "/", { viewport: { width: 1280, height: 900 } }),
  check("phone-sized", "/phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36" }),
]);
await browser.close(); files.close(); store.close();
