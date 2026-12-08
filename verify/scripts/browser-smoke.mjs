// Loads the built app in a real browser: pages answer, no uncaught errors, and the WebMCP tools register and run.
// Run by .github/workflows/browser-smoke.yml against a production build with no database.
import { chromium } from "playwright";

const base = process.env.SMOKE_URL ?? "http://127.0.0.1:3100";
const login = process.env.SMOKE_LOGIN; // user:password, a throwaway guest that exists only in the CI job
if (!login) {
  console.error("SMOKE_LOGIN is not set");
  process.exit(1);
}

const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({
  extraHTTPHeaders: { authorization: `Basic ${Buffer.from(login).toString("base64")}` },
});
// Stand in for the browser's WebMCP API, which a stock Chromium does not offer.
await context.addInitScript(() => {
  const tools = [];
  window.__webmcp = tools;
  Object.defineProperty(document, "modelContext", { configurable: true, value: { registerTool: (tool) => tools.push(tool) } });
});

for (const path of ["/beta", "/", "/open-markets", "/mpp2.23", "/profile"]) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message.split("\n")[0].slice(0, 300)));
  try {
    const response = await page.goto(base + path, { waitUntil: "load", timeout: 45_000 });
    const status = response?.status() ?? 0;
    if (status >= 400) failures.push(`${path}: HTTP ${status}`);
    await page.waitForFunction(() => window.__webmcp.length >= 2, null, { timeout: 15_000 });
    await page.waitForTimeout(2_000);
    console.log(`${path}: HTTP ${status}, ${errors.length} uncaught error(s)`);
  } catch (error) {
    failures.push(`${path}: ${error.message.split("\n")[0]}`);
  }
  for (const message of errors) failures.push(`${path}: ${message}`);
  await page.close();
}

const page = await context.newPage();
await page.goto(base + "/open-markets", { waitUntil: "load", timeout: 45_000 });
await page.waitForFunction(() => window.__webmcp.length >= 2, null, { timeout: 15_000 });
const answers = await page.evaluate(async () => {
  const run = (name, input) => window.__webmcp.find((tool) => tool.name === name).execute(input);
  return [await run("list_open_markets", {}), await run("preview_bet", { marketId: "mkt_smoke", side: "YES", amount: 10 })];
});
// With no database the honest answers are "nothing to show".
if (!/No live market data/.test(answers[0])) failures.push(`list_open_markets answered: ${answers[0].slice(0, 200)}`);
if (!/no live book/.test(answers[1])) failures.push(`preview_bet answered: ${answers[1].slice(0, 200)}`);

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("browser smoke passed");
