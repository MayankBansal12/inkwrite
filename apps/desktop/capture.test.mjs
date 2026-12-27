// Run only on a disposable Xvfb display. No screenshot leaves the test profile.
import { _electron as electron } from "playwright";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";

test("explicit window selection and cancellation in Attach", {
  skip: process.env.INKWRITE_XVFB !== "1",
  timeout: 40000,
}, async t => {
  const profile = await mkdtemp(join(tmpdir(), "inkwrite-capture-"));
  await writeFile(join(profile, "startup"), "editor");
  const executablePath = process.env.INKWRITE_EXECUTABLE;
  const app = await electron.launch({ executablePath, args: ["--user-data-dir=" + profile, ...(executablePath ? [] : ["."])] });
  t.after(async () => {
    await app.close();
    await rm(profile, { recursive: true, force: true });
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(9000);
  await page.locator(".chat-toggle").click();
  await app.evaluate(({ Menu }) => {
    globalThis.choices = [];
    Menu.prototype.popup = function ({ callback }) {
      const options = this.items.filter(i => i.enabled && i.type !== "separator");
      globalThis.choices.push(options.map(i => i.label));
      if (globalThis.choices.length === 1) options[0].click();
      callback();
    };
  });
  const attach = async label => {
    await page.getByRole("button", { name: "Attach", exact: true }).click();
    await page.getByText(label, { exact: true }).click();
  };
  try {
    await attach("Visible page");
    await page.getByText("Page snapshot", { exact: true }).waitFor();
    await page.getByLabel("Remove image").click();
    await attach("Screen snapshot…");
    await page.getByText("Screen snapshot", { exact: true }).waitFor();
    await page.getByLabel("Remove image").click();
    await attach("Screen snapshot…");
    await page.getByRole("button", { name: "Attach", exact: true }).click();
    assert.equal(await app.evaluate(() => globalThis.choices.length), 2);
    assert.equal(await page.locator(".snapshot-chip").count(), 0);
  } catch (error) {
    console.error(await page.locator(".desk-chat").innerText(), await app.evaluate(() => globalThis.choices));
    throw error;
  }
});
