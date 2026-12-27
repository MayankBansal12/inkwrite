import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron as electron } from "playwright";

const executables = {
  linux: "dist/linux-unpacked/inkwrite",
  win32: "dist/win-unpacked/Inkwrite.exe",
  darwin: "dist/mac" + (process.arch === "arm64" ? "-arm64" : "") + "/Inkwrite.app/Contents/MacOS/Inkwrite",
};
const dev = process.env.INKWRITE_DEV === "1";
const executablePath = dev ? undefined : resolve(process.env.INKWRITE_EXECUTABLE || executables[process.platform]);

test("offline workspace, native menu and immediate quit recovery", { timeout: 90000 }, async t => {
  const profile = await mkdtemp(join(tmpdir(), "inkwrite-test-"));
  // Returning local writer. This suite also runs without a web server.
  await writeFile(join(profile, "startup"), "editor");
  let app;
  const errors = [];
  t.after(async () => {
    if (app) await app.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  const launch = async () => {
    app = await electron.launch({ executablePath, args: ["--user-data-dir=" + profile, ...(dev ? ["."] : [])], timeout: 20000 });
    assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    page.on("pageerror", e => { console.error(e); errors.push(e.message); });
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.locator(".prose").waitFor();
    await page.context().setOffline(true);
    return page;
  };
  const menu = label => app.evaluate(({ Menu }, name) => {
    const item = Menu.getApplicationMenu().items.flatMap(top => top.submenu.items).find(i => i.label === name);
    item.click();
  }, label);
  let page = await launch();
  assert.equal(await page.evaluate(() => typeof window.require), "undefined");
  assert.equal(await page.locator(".chat-toggle").count(), 1);
  await page.getByText("Welcome to Inkwrite", { exact: true }).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (process.env.INKWRITE_SCREENSHOT) await page.screenshot({ path: process.env.INKWRITE_SCREENSHOT });
  assert.equal(await page.frameLocator('iframe[title="HTML block"]').locator("#v").textContent(), "387");
  const selectHeading = page.locator(".prose h1");
  await selectHeading.click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  await page.keyboard.press("ControlOrMeta+i");
  const italic = selectHeading.locator("em");
  await italic.waitFor();
  await menu("Undo");
  await italic.waitFor({ state: "detached" });
  await menu("Redo");
  await italic.waitFor();
  await menu("Undo");
  await italic.waitFor({ state: "detached" });
  await page.getByLabel("Rename document").click();
  const titleInput = page.getByLabel("Document name");
  await titleInput.press("End");
  await page.keyboard.type(" test");
  await menu("Undo");
  await page.waitForFunction(() => document.querySelector("input.doc-name")?.value === "Welcome to Inkwrite");
  await menu("Redo");
  await page.waitForFunction(() => document.querySelector("input.doc-name")?.value === "Welcome to Inkwrite test");
  await titleInput.press("Escape");
  await page.locator(".drawing-node img").first().click();
  await page.locator(".drawing-paper").waitFor();
  assert.equal(await page.evaluate(async () => {
    const faces = await document.fonts.load('16px "Excalifont"', "Sketch");
    return faces.some(face => face.status === "loaded");
  }), true);
  await page.keyboard.press("Escape");
  await page.locator(".drawing-editor").waitFor({ state: "detached" });
  // A fresh process should restore the insertion point, not just the file.
  const heading = p => p.locator(".prose > h2").filter({ hasText: "Drawings" });
  await heading(page).evaluate(el => el.scrollIntoView({ block: "center" }));
  await heading(page).click();
  await page.keyboard.press("Home");
  await page.keyboard.type("My ");
  const line = (await heading(page).boundingBox()).y;
  await app.close();
  app = undefined;
  page = await launch();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.activeElement?.classList.contains("prose"));
  assert.ok(Math.abs((await heading(page).boundingBox()).y - line) < 5, "Restore the visible line after quit");
  await page.keyboard.type("saved ");
  assert.equal(await heading(page).innerText(), "My saved Drawings");
  await page.getByLabel("Rename document").click();
  await page.getByLabel("Document name").fill("First notebook");
  await app.close();
  app = undefined;
  page = await launch();
  assert.equal(await page.locator(".doc-name").innerText(), "First notebook");
  await menu("All Documents");
  await page.locator(".library").waitFor();
  await menu("New Document");
  await page.locator(".library").waitFor({ state: "detached" });
  await page.locator(".prose:empty, .prose p:only-child").first().waitFor();
  await menu("Focus Mode");
  await page.locator(".focused-writing").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".focused-writing").waitFor({ state: "detached" });
  await page.locator(".prose").click();
  await page.keyboard.type("My first local document");
  await page.waitForFunction(() => document.querySelector(".doc-name")?.textContent.includes("My first"));
  await page.keyboard.insertText(" — last edit");
  await app.close();
  app = undefined;
  const reopened = await launch();
  assert.equal(await reopened.locator(".prose").innerText(), "My first local document — last edit");
  await reopened.keyboard.press("ControlOrMeta+f");
  await reopened.locator(".find").waitFor();
  await reopened.keyboard.press("Escape");
  await reopened.locator(".wordmark").click();
  await reopened.getByText("Version history", { exact: true }).click();
  await reopened.getByRole("button", { name: "Close version history" }).click();
  const destination = join(profile, "export.html");
  await app.evaluate(({ session }, file) => {
    session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(file);
      item.once("done", (_event, state) => { globalThis.exportStatus = state; });
    });
  }, destination);
  await reopened.locator(".versions, .menu-list").waitFor({ state: "hidden" });
  await menu("Export HTML…");
  for (let attempt = 0; attempt < 100 && !await app.evaluate(() => globalThis.exportStatus); attempt++) {
    await delay(50);
  }
  assert.equal(await app.evaluate(() => globalThis.exportStatus), "completed");
  assert.match(await readFile(destination, "utf8"), /My first local document/);
  // Simulate a full disk. A failed write must keep the window editable.
  await app.evaluate(({ dialog }) => {
    dialog.showErrorBox = () => { globalThis.saveWarning = true; };
  });
  await reopened.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    window.restoreWrites = () => { IDBDatabase.prototype.transaction = transaction; };
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[1] === "readwrite") throw new Error("Disk full");
      return transaction.apply(this, args);
    };
  });
  try {
    await reopened.locator(".prose").click();
    await reopened.keyboard.press("End");
    await reopened.keyboard.insertText("!");
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await reopened.locator(".save-error").waitFor();
    await reopened.waitForFunction(() => !document.body.inert);
    assert.equal(await app.evaluate(() => globalThis.saveWarning), true);
  } finally {
    await reopened.evaluate(() => window.restoreWrites());
  }
  await app.close();
  app = undefined;
  const retried = await launch();
  assert.match(await retried.locator(".prose").innerText(), /!/);
  await menu("New Document");
  await retried.locator(".start-actions").waitFor();
  await retried.locator(".prose").click();
  await retried.keyboard.type("Before rename");
  await retried.locator(".chat-toggle").click();
  const message = retried.getByLabel("Message", { exact: true });
  await message.fill("Initial prompt");
  await retried.getByLabel("Rename document").click();
  await retried.getByLabel("Document name").fill("Final title");
  await retried.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = original.apply(this, args);
      if (args[1] === "readwrite") {
        const stop = performance.now() + 350;
        const hold = () => {
          if (performance.now() < stop) tx.objectStore("kv").get("hold").onsuccess = hold;
        };
        hold();
      }
      return tx;
    };
  });
  await retried.keyboard.press("Enter");
  await message.fill("Final prompt");
  await app.close();
  app = undefined;
  const restored = await launch();
  assert.equal(await restored.locator(".doc-name").innerText(), "Final title");
  await restored.locator(".chat-toggle").click();
  await restored.waitForFunction(() => document.querySelector(".desk-chat textarea")?.value === "Final prompt");
  await restored.getByTitle("Close assistant").click();
  await restored.locator(".prose").evaluate(el => {
    const data = new DataTransfer();
    data.setData("text/html", '<img src="https://example.test/photo.png" alt="Test image">');
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await restored.locator(".photo-external").waitFor();
  assert.deepEqual(errors, []);
});
