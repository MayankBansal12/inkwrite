// Exercise the real desktop entry points with a disposable profile and local web server.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron } from "playwright";

const { origin } = JSON.parse(await readFile("build/service.json", "utf8"));
const executablePath = process.env.INKWRITE_EXECUTABLE;
const screenshot = async (page, name) => {
  if (!process.env.BB_THREAD_STORAGE) return;
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  // Avoid Playwright injecting inline styles into server-rendered inputs.
  await page.screenshot({ path: join(process.env.BB_THREAD_STORAGE, name + ".png"), caret: "initial" });
};

test("first launch, local library, editing, return to cloud and relaunch", { timeout: 85000 }, async t => {
  assert.equal(origin, "http://127.0.0.1:3001");
  const profile = await mkdtemp(join(tmpdir(), "inkwrite-startup-"));
  let app;
  t.after(async () => {
    await app?.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  const launch = async () => {
    await app?.close();
    app = await electron.launch({ executablePath, args: ["--user-data-dir=" + profile, ...(executablePath ? [] : ["."])] });
    const page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    return page;
  };
  const welcome = await launch();
  const device = page => page.locator(".welcome-device");
  await device(welcome).waitFor();
  assert.equal(app.windows().length, 1);
  await app.evaluate(({ app }) => app.emit("second-instance", {}, [], ""));
  assert.equal(app.windows().length, 1);
  await screenshot(welcome, "start-welcome");
  const window = await app.browserWindow(welcome);
  await window.evaluate(w => w.setSize(720, 500));
  await welcome.waitForFunction(() => innerWidth <= 720);
  await screenshot(welcome, "start-small");
  assert.ok(await device(welcome).evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  await window.evaluate(w => w.setSize(1240, 860));
  await window.dispose();
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].once("close", () => {
      globalThis.localVisible = BrowserWindow.getAllWindows().some(w =>
        w.isVisible() && w.webContents.getURL().startsWith("inkwrite://editor/"));
    });
  });
  const next = app.waitForEvent("window", { timeout: 10000 });
  const dismissed = welcome.waitForEvent("close", { timeout: 10000 });
  await device(welcome).click();
  let local = await next;
  await local.locator(".open-card").first().waitFor();
  await dismissed;
  assert.equal(await app.evaluate(() => globalThis.localVisible), true);
  assert.equal(app.windows().length, 1);
  await screenshot(local, "start-local");
  local = await launch();
  await local.getByRole("button", { name: "New document", exact: true }).click();
  await local.waitForFunction(() => document.activeElement?.classList.contains("prose"));
  await local.keyboard.type("My local page");
  await local.getByLabel("All documents", { exact: true }).click();
  const page = p => p.getByRole("button", { name: "Open My local page" });
  await page(local).waitFor();
  local = await launch();
  await page(local).click();
  await local.waitForFunction(() => document.activeElement?.classList.contains("prose"));
  await local.keyboard.type(" continued");
  local = await launch();
  assert.equal(await local.locator(".prose").innerText(), "My local page continued");
  await local.getByLabel("All documents", { exact: true }).click();
  const reopen = app.waitForEvent("window", { timeout: 10000 });
  await local.getByRole("button", { name: "Cloud documents" }).click();
  const cloud = await reopen;
  await device(cloud).waitFor();
  const restarted = await launch();
  await device(restarted).waitFor();
  assert.equal(app.windows().length, 1);
});

test("the cloud window can open local files while unavailable or still connecting", { timeout: 45000 }, async t => {
  const profile = await mkdtemp(join(tmpdir(), "inkwrite-offline-"));
  const app = await electron.launch({ executablePath, args: ["--user-data-dir=" + profile, ...(executablePath ? [] : ["."])] });
  t.after(async () => {
    await app.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  const cloud = await app.firstWindow();
  await cloud.locator(".welcome-device").waitFor();
  const device = app.waitForEvent("window", { timeout: 12000 });
  await app.evaluate(({ dialog, session, BrowserWindow }, origin) => {
    dialog.showMessageBox = async (_, options) => {
      globalThis.offlineChoice = options.buttons[0];
      return { response: 0 };
    };
    session.fromPartition("persist:inkwrite-cloud").webRequest.onBeforeRequest(
      { urls: [origin + "/docs"] }, (_, respond) => respond({ cancel: true })
    );
    BrowserWindow.getAllWindows()[0].webContents.reload();
  }, origin);
  const local = await device;
  await local.locator(".library").waitFor();
  assert.equal(await app.evaluate(() => globalThis.offlineChoice), "Write on this device");
  await app.evaluate(({ session }, origin) => {
    session.fromPartition("persist:inkwrite-cloud").webRequest.onBeforeRequest(
      { urls: [origin + "/docs"] }, (_, respond) => { globalThis.finishConnecting = respond; }
    );
  }, origin);
  const opening = app.waitForEvent("window");
  await local.getByRole("button", { name: "Cloud documents" }).click();
  const loading = await opening;
  // Playwright waits for the pending top-level navigation before resolving
  // locators. Use native pointer input on the loading screen instead.
  await new Promise(resolve => setTimeout(resolve, 1400));
  const dialog = await app.browserWindow(loading);
  if (process.env.BB_THREAD_STORAGE) {
    const png = await dialog.evaluate(async w => (await w.capturePage()).toPNG().toString("base64"));
    await writeFile(join(process.env.BB_THREAD_STORAGE, "start-delay.png"), Buffer.from(png, "base64"));
  }
  const closed = loading.waitForEvent("close", { timeout: 8000 });
  await dialog.evaluate(w => {
    const [width, height] = w.getContentSize();
    const point = { x: Math.round(width / 2), y: Math.round(height / 2 + 47), button: "left", clickCount: 1 };
    for (const type of ["mouseMove", "mouseDown", "mouseUp"]) w.webContents.sendInputEvent({ type, ...point });
  });
  await closed;
  await app.evaluate(() => globalThis.finishConnecting?.({ cancel: true }));
  assert.equal(app.windows().length, 1);
  assert.ok(await local.locator(".library").isVisible());
});
