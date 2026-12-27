// Requires the local web service. Opens no browser and creates no account.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { _electron as electron } from "playwright";

const { origin } = JSON.parse(await readFile("build/service.json", "utf8"));
const executablePath = process.env.INKWRITE_EXECUTABLE;

test("cancel, reopen and change the destination during desktop sign-in", { timeout: 75000 }, async t => {
  assert.equal(origin, "http://127.0.0.1:3001");
  const profile = await mkdtemp(join(tmpdir(), "inkwrite-signin-"));
  const app = await electron.launch({ executablePath, args: ["--user-data-dir=" + profile, ...(executablePath ? [] : ["."])] });
  t.after(async () => {
    await app.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  const welcome = await app.firstWindow();
  await welcome.getByRole("heading", { name: "Sign in or create an account" }).waitFor();
  const device = app.waitForEvent("window");
  await welcome.getByText("Write on this device", { exact: true }).click();
  const local = await device;
  await local.locator(".library").waitFor();
  await app.evaluate(({ shell, session }) => {
    globalThis.logins = [];
    shell.openExternal = async url => { globalThis.logins.push(new URL(url)); };
    const net = session.fromPartition("persist:inkwrite-cloud").webRequest;
    net.onBeforeRequest({ urls: ["http://127.0.0.1:3001/docs/first"] }, (_request, respond) => {
      globalThis.continueOpening = () => { net.onBeforeRequest(null); respond({ cancel: false }); };
    });
  });
  const open = async path => app.evaluate(async ({ clipboard, Menu }, url) => {
    await clipboard.writeText(url);
    await Menu.getApplicationMenu().items.flatMap(item => item.submenu.items)
      .find(item => item.label === "Open Copied Document Link").click();
  }, origin + path);
  const opening = app.waitForEvent("window");
  await open("/docs/first");
  const cloud = await opening;
  cloud.setDefaultTimeout(15000);
  for (let i = 0; i < 100; i++) {
    if (await app.evaluate(() => !!globalThis.continueOpening)) break;
    await delay(100);
  }
  try {
    await delay(450);
    const visible = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
      .some(w => w.isVisible() && w.webContents.getURL().startsWith("data:text/html")));
    assert.ok(visible, "Show progress before the cloud service responds");
    if (process.env.BB_THREAD_STORAGE) {
      const window = await app.browserWindow(cloud);
      const png = await window.evaluate(async w => (await w.capturePage()).toPNG().toString("base64"));
      await writeFile(join(process.env.BB_THREAD_STORAGE, "opening-cloud.png"), Buffer.from(png, "base64"));
      await window.dispose();
    }
  } finally {
    await app.evaluate(() => globalThis.continueOpening?.());
  }
  const action = label => cloud.getByText(label, { exact: true });
  const first = action("Continue with Google");
  await action("Write on this device").waitFor();
  const titles = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => w.getTitle()));
  assert.ok(titles.some(title => title.endsWith(" · Cloud")));
  assert.ok(titles.some(title => title.endsWith(" · On this device")));
  async function started(count) {
    await action("Continue in your browser").waitFor();
    for (let i = 0; i < 100; i++) {
      if (await app.evaluate(() => globalThis.logins.length) === count) return;
      await delay(100);
    }
    assert.fail("No sign-in request");
  }
  await first.click();
  await started(1);
  await action("Open again").click();
  await started(2);
  await action("Cancel").click();
  await first.waitFor();
  await first.click();
  await started(3);
  await open("/docs/second");
  await cloud.waitForURL(origin + "/docs/second");
  await first.waitFor();
  // Simulate cancellation in each of the three previous browser tabs. The
  // server should recognize its own state, but each listener must be gone.
  const stale = await app.evaluate(async (_electron, host) => {
    for (const url of globalThis.logins) {
      if (url.origin !== "https://api.workos.com") return "bad provider";
      const callback = new URL("/callback", host);
      callback.searchParams.set("state", url.searchParams.get("state"));
      const result = await fetch(callback, { redirect: "manual" });
      const target = new URL(result.headers.get("location"));
      if (target.hostname !== "127.0.0.1" || target.protocol !== "http:") return "bad callback";
      try {
        await fetch(target, { redirect: "manual", signal: AbortSignal.timeout(1500) });
        return "old listener still open";
      } catch (error) {
        if (error.cause?.code !== "ECONNREFUSED") return "unexpected callback failure";
      }
    }
    return "closed";
  }, origin);
  assert.equal(stale, "closed");
  assert.equal(cloud.url(), origin + "/docs/second");
  await cloud.close();
});
