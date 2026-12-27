// Opt in only on a local Next server with test WorkOS and development Convex.
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { _electron as electron, chromium } from "playwright";
const { WorkOS } = createRequire(new URL("../web/package.json", import.meta.url))("@workos-inc/node");
const env = process.env;
const { origin, shareOrigin } = JSON.parse(await readFile("build/service.json", "utf8"));
const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = async (page, name) => {
  if (!env.BB_THREAD_STORAGE) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(env.BB_THREAD_STORAGE, name + ".png"), animations: "disabled" });
};

test("desktop and web use the same account, document and live edits", { timeout: 160000 }, async t => {
  assert.equal(origin, "http://127.0.0.1:3001");
  assert.ok(env.CONVEX_DEPLOYMENT?.startsWith("dev:") && env.WORKOS_API_KEY?.startsWith("sk_test_"));
  const profile = await mkdtemp(join(tmpdir(), "inkwrite-check-"));
  const executablePath = env.INKWRITE_EXECUTABLE;
  const launch = () => electron.launch({ executablePath, args: ["--user-data-dir=" + profile, ...(executablePath ? [] : ["."])] });
  let app = await launch();
  t.after(async () => {
    await app.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  const welcome = await app.firstWindow();
  const device = app.waitForEvent("window");
  await welcome.getByText("Write on this device", { exact: true }).click();
  const local = await device;
  local.setDefaultTimeout(20000);
  await local.locator(".open-card").first().click();
  await local.locator(".prose").waitFor();
  local.on("response", response => { if (response.url().endsWith("/api/chat")) console.log("Chat service status", response.status()); });
  await shot(local, "desktop-editor");
  await button(local, "Ask Ink").click();
  await local.getByLabel("Message", { exact: true }).fill("Respond with the single word hello");
  await local.getByLabel("Message", { exact: true }).press("Enter");
  await button(local, "Send without text").click();
  await local.locator(".reply").filter({ hasText: /hello/i }).first().waitFor({ timeout: 60000 }).catch(async error => { await shot(local, "desktop-chat-error"); throw error; });
  assert.match(await local.locator(".reply").first().innerText(), /hello/i);
  await shot(local, "desktop-ink");
  await local.getByTitle("Close assistant").click();
  console.log("Ask Ink replied");
  const opening = app.waitForEvent("window");
  await local.locator(".wordmark").click();
  await local.getByText("Cloud documents", { exact: true }).click();
  const cloud = await opening;
  cloud.setDefaultTimeout(30000);
  await cloud.getByText("Continue with Google").waitFor();
  assert.equal(await cloud.evaluate(() => typeof window.inkwrite), "undefined");
  await shot(cloud, "desktop-signin");
  console.log("Cloud sign-in opened");
  const started = await app.evaluate(async ({ session }) => {
    const result = await session.fromPartition("persist:inkwrite-cloud").fetch("http://127.0.0.1:3001/desktop/session", {
      method: "POST", headers: { "content-type": "application/json", "x-inkwrite-desktop": "1" },
      body: JSON.stringify({ action: "start", provider: "GoogleOAuth", nonce: "a".repeat(43), challenge: "b".repeat(43), port: 51763 }),
    });
    const link = new URL((await result.json()).url);
    return [link.origin, link.searchParams.get("redirect_uri"), link.searchParams.get("code_challenge_method")];
  });
  assert.deepEqual(started, ["https://api.workos.com", "http://localhost:3001/callback", "S256"]);
  console.log("OAuth initiation passed");
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  t.after(() => browser.close());
  const web = await browser.newPage({ viewport: local.viewportSize() || { width: 1240, height: 860 } });
  await web.goto(origin + "/playground");
  await web.locator(".prose").waitFor();
  await shot(web, "web-editor");
  await web.goto(origin + "/docs");
  await web.getByText("Continue with Google").waitFor();
  await shot(web, "web-signin");
  const workos = new WorkOS({ apiKey: env.WORKOS_API_KEY, clientId: env.WORKOS_CLIENT_ID });
  const email = "inkwrite-desktop-" + crypto.randomUUID() + "@inkwrite.example.test";
  const user = await workos.userManagement.createUser({ email, firstName: "Ink", emailVerified: true });
  t.after(() => workos.userManagement.deleteUser(user.id));
  const session = async () => {
    const { code } = await workos.userManagement.createMagicAuth({ email });
    const { sealedSession } = await workos.userManagement.authenticateWithMagicAuth({
      email, code, clientId: env.WORKOS_CLIENT_ID, session: { sealSession: true, cookiePassword: env.WORKOS_COOKIE_PASSWORD },
    });
    assert.ok(sealedSession);
    return { name: "wos-session", value: sealedSession, url: origin, httpOnly: true };
  };
  await app.evaluate(({ session }, cookie) => session.fromPartition("persist:inkwrite-cloud").cookies.set({
    ...cookie, expirationDate: Date.now() / 1000 + 600,
  }), await session());
  await web.context().addCookies([await session()]);
  await cloud.reload();
  await cloud.getByText("Start a new document", { exact: true }).waitFor();
  console.log("Cloud library opened");
  await shot(cloud, "desktop-library");
  await cloud.getByText("Start a new document", { exact: true }).click();
  const prose = page => page.locator(".ProseMirror").first();
  await prose(cloud).waitFor();
  await prose(cloud).click();
  await cloud.keyboard.type("From Fedora.");
  await cloud.locator('.cloud-state[aria-label="Saved"]').waitFor({ state: "attached" });
  assert.ok(cloud.url().startsWith(origin + "/docs/"));
  console.log("Cloud document saved");
  await web.goto(cloud.url());
  await web.getByText("From Fedora.", { exact: true }).first().waitFor();
  await prose(web).click();
  await web.keyboard.press("End");
  await web.keyboard.insertText(" From the web.");
  await cloud.waitForFunction(() => document.querySelector(".ProseMirror")?.innerText.includes("From the web."));
  await shot(cloud, "desktop-cloud");
  await shot(web, "web-cloud");
  await button(cloud, "Share").click();
  await button(cloud, "Copy link").click();
  await button(cloud, "Copied").waitFor();
  assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), shareOrigin + new URL(cloud.url()).pathname);
  await shot(cloud, "desktop-share");
  console.log("Live edits and link copy passed");
  await cloud.keyboard.press("Escape");
  await button(cloud, "Page").click();
  await button(cloud, "Dark").click();
  await local.locator('.desk[data-theme="Dark"]').waitFor();
  await button(cloud, "Light").click();
  await cloud.keyboard.press("Escape");
  await button(cloud, "Ask Ink").click();
  await button(cloud, "Attach").click();
  await cloud.getByText("Reference another document", { exact: true }).click();
  const dialog = app.waitForEvent("window", { timeout: 8000 });
  await cloud.getByText("Choose from this device…").click();
  const picker = await dialog;
  await picker.getByText("Welcome to Inkwrite", { exact: true }).click({ timeout: 6000 });
  await shot(picker, "desktop-picker");
  await picker.getByText("Use as reference").click();
  await cloud.locator(".desk-chat").getByText("Welcome to Inkwrite", { exact: true }).waitFor();
  console.log("Page settings and local reference passed");
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_window, options) => {
      globalThis.warning = options.message;
      return { response: 0 };
    };
  });
  await cloud.evaluate(() => {
    // Keep one real draft transaction in flight across a navigation attempt.
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (this.name === "wavmo-editor" && args[1] === "readwrite") {
        IDBDatabase.prototype.transaction = transaction;
        const stop = performance.now() + 1500;
        window.draftPending = true;
        tx.addEventListener("complete", () => { window.draftPending = false; });
        const hold = () => {
          if (performance.now() < stop) tx.objectStore("kv").get("hold").onsuccess = hold;
        };
        hold();
      }
      return tx;
    };
  });
  await cloud.getByLabel("Message", { exact: true }).fill("A cloud chat draft");
  await cloud.waitForFunction(() => window.draftPending, null, { timeout: 1200 });
  const current = cloud.url();
  await app.evaluate(async ({ clipboard, Menu }, url) => {
    await clipboard.writeText(url);
    await Menu.getApplicationMenu().items.flatMap(top => top.submenu.items)
      .find(i => i.label === "Open Copied Document Link").click();
  }, shareOrigin + "/docs/other");
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.match(await app.evaluate(() => globalThis.warning), /synced/);
  assert.equal(cloud.url(), current);
  await cloud.waitForFunction(() => !window.draftPending);
  await app.evaluate(() => { globalThis.warning = undefined; });
  console.log("Pending changes blocked copied link navigation");
  await cloud.evaluate(() => {
    window.addEventListener("beforeunload", event => { event.preventDefault(); event.returnValue = true; }, { once: true });
  });
  await app.evaluate(({ app }) => { setTimeout(() => app.quit(), 10); });
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.match(await app.evaluate(() => globalThis.warning), /synced/);
  assert.ok(!local.isClosed() && !cloud.isClosed());
  await cloud.close();
  console.log("Quit veto kept both windows open");
  const reopening = app.waitForEvent("window", { timeout: 8000 });
  await app.evaluate(async ({ clipboard, Menu }, url) => {
    await clipboard.writeText(url);
    await Menu.getApplicationMenu().items.flatMap(top => top.submenu.items)
      .find(i => i.label === "Open Copied Document Link").click();
  }, current);
  const restored = await reopening;
  await button(restored, "Ask Ink").click({ timeout: 20000 });
  await restored.waitForFunction(() => document.querySelector(".desk-chat textarea")?.value === "A cloud chat draft");
  console.log("Reopened the shared document with the saved draft");
  assert.equal(await local.locator(".prose").isVisible(), true);
  await restored.bringToFront();
  await app.close();
  app = await launch();
  const home = await app.firstWindow();
  await home.getByText("Start a new document", { exact: true }).waitFor({ timeout: 20000 });
  await home.locator('a[href="' + new URL(current).pathname + '"]').first().waitFor();
  assert.equal(app.windows().length, 1);
  await shot(home, "start-account");
  console.log("Cold launch restored the signed-in document library");
});
