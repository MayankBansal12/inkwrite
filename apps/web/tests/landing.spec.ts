import { expect, test, type Page } from "@playwright/test";

for (const width of [1280, 390]) {
  test(`Start writing focuses a fresh page and resumes edits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(page.locator("h1").getByRole("img", { name: "inkwrite" })).toBeVisible();
    const hero = page.locator('section[aria-labelledby="name"]');
    await expect(hero.locator("[data-eyes]")).toHaveCount(1);
    const start = page.getByRole("main").getByRole("link", { name: "start writing" });
    await expect(page.locator('a[href="/playground?start=blank"]').filter({ hasText: "start writing" })).toHaveCount(3);
    await start.click();
    await expect(page).toHaveURL(/\/playground\?start=blank$/);
    const title = page.locator(".prose");
    await expect(title).toBeFocused({timeout:20000});
    await expect(title).toHaveText("");
    await expect(page.getByRole("button", { name: "Inkwrite", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ask Ink" }).locator(".ink-mascot")).toBeVisible();
    await expect(title).toBeInViewport();
    await title.click();
    await page.keyboard.press("End");
    await page.keyboard.type("First line");
    await expect(title).toHaveText("First line");
    await page.goto("/");
    await start.click();
    await expect(title).toHaveText("First line");
  });
}

test("selection uses ink on warm paper and respects forced colors", async ({ page }) => {
  for (const look of ["dusk", "press"]) {
    await page.goto("/?look=" + look);
    const tagline = page.locator("#name + p");
    await tagline.selectText();
    const selection = () => tagline.evaluate(node => {
      const style = getComputedStyle(node, "::selection");
      return [style.color, style.backgroundColor];
    });
    const paper = look === "dusk" ? "rgb(255, 189, 100)" : "rgb(255, 218, 145)";
    expect(await selection()).toEqual(["rgb(29, 32, 51)", paper]);
    await page.emulateMedia({ forcedColors: "active" });
    expect((await selection())[1]).not.toBe(paper);
    await page.emulateMedia({ forcedColors: "none" });
  }
});

test("dusk carries into a new editor without overriding a saved appearance", async ({ page }) => {
  const start = page.getByRole("main").getByRole("link", { name: "start writing" });
  // Next may remount the loading shell before the workspace bundle arrives.
  await page.addInitScript(() => {
    if (location.pathname !== "/playground") return;
    function sample() {
      const loading = document.querySelector<HTMLElement>(".starting-page, .opening-document");
      if (loading && loading.dataset.theme !== "Dark") document.documentElement.dataset.lightFrame = "true";
      if (!document.querySelector(".desk")) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.goto("/?look=dusk");
  await start.click();
  await expect(page.locator(".app")).toHaveAttribute("data-theme", "Dark");
  expect(await page.locator("html").getAttribute("data-light-frame")).toBeNull();
  await page.evaluate(() => localStorage.setItem("wavmo.appearance", JSON.stringify({ theme: "Light" })));
  await page.goto("/?look=dusk");
  await start.click();
  await expect(page.locator(".app")).toHaveAttribute("data-theme", "Light");
});

test("a new day draft opens on the same paper with or without a first line", async ({ page }) => {
  await page.goto("/?look=press");
  await page.getByRole("main").getByRole("link", { name:"start writing" }).click();
  await expect(page.locator(".app")).toHaveAttribute("data-theme", "Sepia");
});

test("Cloud docs offers sign-in and a way back to the local editor", async ({ page }) => {
  await page.goto("/");
  const cloud = page.getByRole("main").getByRole("link", { name: "Sign in to share" });
  test.skip(await cloud.count() === 0, "Cloud authentication is disabled");
  await cloud.click();
  await expect(page.getByRole("textbox", {name:"Email address"})).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
  await page.getByText("More options").click();
  await expect(page.getByRole("link", {name:"GitHub"})).toBeVisible();
  await expect(page.getByRole("link", {name:"Apple"})).toBeVisible();
  await page.getByRole("link", {name:/Try the playground/}).click();
  await expect(page).toHaveURL(/\/playground$/);
});

test("the footer explains storage, AI and access", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("main")).toContainText("OpenCode Go");
  await page.getByRole("link", { name: "Terms of use" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("main")).toContainText("free for individuals");
  await expect(page.getByRole("link", { name: "Start writing" })).toHaveAttribute("href", "/playground");
});

test("Open in Inkwrite keeps the landing page draft", async ({ page }) => {
  await page.goto("/");
  const draft = page.locator("#your-turn .prose");
  await draft.fill("A note from the landing page", {timeout: 20000});
  await page.getByRole("button", {name:"open in inkwrite"}).click();
  await expect(page).toHaveURL(/\/playground$/);
  await expect(page.locator(".prose")).toHaveText("A note from the landing page");
});


// The landing page (/lp-v0). Run against a production build, for example
// BASE_URL=http://127.0.0.1:3450 npx playwright test tests/landing.spec.ts

async function writeInLandingDraft(page: Page, text: string) {
  await page.goto("/lp-v0?look=press");
  await page.locator("#your-turn textarea:visible, #your-turn .prose:visible").first().click();
  await page.keyboard.type(text);
  // The editor takes over from the plain field without losing a key.
  await page.waitForFunction(() => (window as { __pen?: { live: boolean } }).__pen?.live);
  await expect(page.locator("#your-turn .prose")).toHaveText(text);
}

test("the plain draft only claims a local save after storage succeeds", async ({ page }) => {
  // Keep the early textarea in place before the rich editor loads.
  await page.route(/\/_next\/static\/.*\.js(\?|$)/, route => route.abort());
  await page.goto("/");
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = setItem;
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  const draft = page.locator("#your-turn textarea");
  await draft.fill("First line");
  await expect(page.locator("#your-turn")).toHaveAttribute("data-unsaved", "");
  await draft.fill("First line.");
  await expect(page.locator("#your-turn")).not.toHaveAttribute("data-unsaved");
  await page.getByRole("main").getByRole("link", {name:"start writing"}).click();
  await expect(page.locator("[data-draft-loading]")).toBeInViewport({ timeout: 10000 });
  await expect(draft).toHaveValue("First line.");
});

test("a failed draft handoff shows an inline error and lets the writer retry", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await writeInLandingDraft(page, "Keep this sentence.");
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[1] === "readwrite") {
        IDBDatabase.prototype.transaction = transaction;
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return transaction.apply(this, args);
    };
  });
  await page.getByRole("main").getByRole("link", {name:"start writing"}).click();
  await expect(page.locator("#your-turn [role=alert]")).toBeInViewport();
  await expect(page.locator("#your-turn .prose")).toHaveText("Keep this sentence.");
  const retry = page.locator("[data-open-draft]");
  await expect(retry).toBeFocused();
  await retry.click();
  await page.waitForURL("**/playground");
  await expect(page.locator(".prose")).toHaveText("Keep this sentence.");
});

test("write in the landing draft, then open in inkwrite: same words, same look", async ({ page }) => {
  await writeInLandingDraft(page, "Travel light, write often.");
  await page.getByRole("button", { name: /open in inkwrite/ }).click();
  await page.waitForURL("**/playground");
  const editor = page.locator(".prose");
  await expect(editor).toHaveText("Travel light, write often.");
  await expect(page.locator("[data-theme]").first()).toHaveAttribute("data-theme", "Sepia");
  await expect(editor.locator("p").first()).toHaveCSS("font-family", /DM Sans/);
  await expect(editor.locator("p").first()).toHaveCSS("font-size", "18px");
});

test("an appearance someone already chose is never changed", async ({ page }) => {
  const chosen = JSON.stringify({ font: "Mono", custom: "", size: 22, spacing: "Loose", width: "Normal", theme: "Dark" });
  await page.goto("/lp-v0");
  await page.evaluate(value => localStorage.setItem("wavmo.appearance", value), chosen);
  await writeInLandingDraft(page, "Mine.");
  await page.getByRole("button", { name: /open in inkwrite/ }).click();
  await page.waitForURL("**/playground");
  await expect(page.locator(".prose")).toHaveText("Mine.");
  expect(await page.evaluate(() => localStorage.getItem("wavmo.appearance"))).toBe(chosen);
  await expect(page.locator("[data-theme]").first()).toHaveAttribute("data-theme", "Dark");
});

async function openScene(page: Page, id: string) {
  await page.goto("/lp-v0");
  const card = page.locator(id);
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute("data-ready", "true", { timeout: 20000 });
  return card;
}

test("write together: what the link allows decides what Ram can do", async ({ page }) => {
  const card = await openScene(page, "#together-player");
  const line = card.getByText("Try again at showtime.");
  const comment = card.getByText("Under the balcony or in front of it?");
  await expect(card.getByText("Sign-in required")).toBeVisible();
  await expect(card.getByText("parth@example.test")).toBeVisible();
  await expect(line).toBeVisible();
  const height = await card.evaluate(node => (node as HTMLElement).offsetHeight);

  async function choose(role: string) {
    await card.getByRole("button", { name: "General access" }).click();
    await card.getByRole("menuitem", { name: new RegExp(role) }).click();
  }
  await choose("Restricted");
  await expect(card).toContainText("Ram needs access");
  await expect(line).toBeVisible();
  await choose("Viewer");
  await expect(line).toBeVisible();
  await expect(comment).toBeVisible();
  await expect(card).toContainText("Ram is reading");
  expect(await card.evaluate(node => (node as HTMLElement).offsetHeight)).toBe(height);
  await choose("Commenter");
  await expect(card).toContainText("Ram can comment");
  await expect(comment).toBeVisible();
  await expect(line).toBeVisible();
  await choose("Editor");
  await expect(line).toBeVisible();
  await expect(comment).toBeVisible();
  expect(await card.evaluate(node => (node as HTMLElement).offsetHeight)).toBe(height);
});

test("write together copies a link to this page", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const card = await openScene(page, "#together-player");
  await card.getByRole("button", { name: "Copy demo link" }).click();
  await expect(page.getByText("Copied a link to this demo")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL("/#together", page.url()).href);
});

test("rewind returns to the edited draft and retains the earlier version", async ({ page }) => {
  const card = await openScene(page, "#rewind-player");
  await expect(card.locator(".cloud-history .rewind")).toBeVisible();
  await expect(card.getByRole("navigation", {name:"Saved versions"})).toBeVisible();
  const lost = card.getByText("With a full house, it lasted 1.2 seconds.");
  const slider = card.getByRole("slider");
  await card.getByRole("button",{name:"Pause Rewind demo"}).click();
  await expect(card.getByRole("button",{name:"Play Rewind demo"})).toBeVisible();
  // Pausing on the newest revision leaves Latest disabled.
  await slider.fill("3");
  await expect(lost).toBeVisible();
  await card.getByRole("button", { name: "Latest" }).click();
  await expect(card).toContainText("The echo faded faster.");
  await expect(lost).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Restore this version" })).toHaveCount(0);

  await slider.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", /^Version 4 of 7, 4:31 pm, Parth$/);
  await expect(lost).toBeVisible();
  await card.getByRole("button", {name:"Compare with"}).click();
  await card.getByRole("menuitem", {name:"Current version"}).click();
  await expect(card.locator(".versions-paper")).toContainText("2.4");
  await card.getByRole("button", {name:"View selected version"}).click();
  await card.getByRole("button", { name: "Restore this version" }).click();
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(slider).toHaveValue("3");
  await card.getByRole("button", { name: "Restore this version" }).click();
  await card.getByRole("button",{name:"Restore for everyone"}).click();
  await expect(card.locator(".prose")).toBeFocused();
  await expect(card.getByRole("status")).toHaveText("Restored Parth’s 4:31 pm draft.");
  await expect(card.getByRole("button",{name:"Play Rewind demo"})).toBeVisible();
  await expect(lost).toBeVisible();
  await card.getByRole("button", {name:"Version history"}).click();
  await expect(slider).toHaveAttribute("aria-valuetext", /^Version 8 of 8, Just now, Rishi$/);
  await slider.fill("6");
  await expect(card).toContainText("The echo faded faster.");
});

test("Rewind preserves a replacement paragraph and its formatting", async ({ page }) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  const card = await openScene(page, "#rewind-player");
  await card.getByRole("button", {name:"Close version history"}).click();
  const editor = card.locator(".ProseMirror");
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("New measurement");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type(" 1.4 s");
  await card.getByRole("button", {name:"Version history"}).click();
  await expect(card.locator(".versions-page")).toHaveText("New measurement 1.4 s");
  await card.getByRole("button", {name:"Close version history"}).click();
  await expect(editor.locator("strong")).toHaveText(" 1.4 s");
});

test("Rewind loops through the restore without moving the page or taking focus", async ({page}) => {
  const card = await openScene(page, "#rewind-player");
  const height = await card.evaluate(node => node.clientHeight);
  await expect(card.getByText("Restored Parth’s 4:31 pm draft.")).toBeVisible({timeout:12000});
  await expect(card.getByRole("button",{name:"Pause Rewind demo"})).toBeVisible();
  expect(await card.evaluate(node => node.clientHeight)).toBe(height);
  expect(await card.evaluate(node => node.contains(document.activeElement))).toBe(false);
  await expect(card.getByRole("slider")).toBeVisible({timeout:8000});
  await expect(card.getByText("reset demo")).toHaveCount(0);
});

test("rewind restores the version on screen, even during its replay", async ({ page }) => {
  await page.goto("/lp-v0");
  const card = page.locator("#rewind-player");
  // Watch from inside the page and press the moment the replay has moved.
  const caught = page.waitForFunction(() => {
    const card = document.getElementById("rewind-player")!;
    const slider = card.querySelector("input")!;
    if (!card.dataset.ready || slider.value !== "5") return false;
    const shown = Array.from(card.querySelectorAll("p"), p => p.textContent);
    const restore = Array.from(card.querySelectorAll("button")).find(b => b.textContent === "Restore this version")!;
    restore.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    restore.click();
    return shown;
  }, undefined, { timeout: 30000 });
  await page.evaluate(() => scrollTo(0, 200));
  await expect(card).toHaveAttribute("data-ready", "true", { timeout: 20000 });
  await card.scrollIntoViewIfNeeded();
  const shown = await (await caught).jsonValue() as string[];
  const slider = card.getByRole("slider");
  await card.getByRole("button",{name:"Restore for everyone"}).click();
  await expect(card.locator(".prose p")).toHaveText(shown);
  await card.getByRole("button", {name:"Version history"}).click();
  await expect(slider).toHaveAttribute("aria-valuetext", /^Version 8 of 8, Just now, Rishi$/);
  // Another earlier version can still be restored afterwards.
  await slider.fill("0");
  await card.getByRole("button", { name: "Restore this version" }).click();
  await card.getByRole("button",{name:"Restore for everyone"}).click();
  await card.getByRole("button", {name:"Version history"}).click();
  await expect(slider).toHaveAttribute("aria-valuetext", /^Version 9 of 9, Just now, Rishi$/);
});

test("ask ink: take one change, keep the other, undo, and play again", async ({ page }) => {
  const card = await openScene(page, "#ask-ink-player");
  const paragraph = card.locator(".prose p").last();
  await card.getByRole("button", { name:"Show original" }).click();
  await expect(paragraph.locator(".ai-removed")).toHaveCount(0);
  await card.getByRole("button", { name:"Show suggestion" }).click();
  await card.getByRole("button", { name: "Apply change" }).click();
  await expect(paragraph.locator(".ai-removed")).toHaveText("Maybe it");
  await card.getByRole("button", { name: "Discard",exact:true }).click();
  await expect(paragraph).toHaveText("Because the hall was full, the echo faded faster. Maybe it was the winter coats.");
  await expect(card.getByRole("status")).toContainText('you kept your "Maybe"');
  await expect(card.locator("section:has(> output)")).toBeFocused();
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card.locator(".review-bar")).toBeFocused();
  await expect(paragraph.locator(".ai-removed")).toHaveText("Maybe it");
  await card.getByRole("button", { name: "Accept",exact:true }).click();
  await expect(paragraph).toContainText("faster. It was the winter coats.");
  await expect(card.getByRole("button", {name:/^Ask Ink$|start over/i})).toHaveCount(0);
  // Leave only the playback control and the last few pixels on screen.
  await card.evaluate(node => window.scrollBy(0, node.getBoundingClientRect().bottom - 20));
  await card.getByRole("button", { name: "Play Ask Ink demo" }).click();
  await expect(card).toHaveAttribute("data-running", "");
  await expect(paragraph.locator(".ai-removed")).toHaveCount(2,{timeout:10000});
  await card.getByRole("button", { name: "Discard all" }).click();
  await expect(paragraph).toHaveText(/^Due to the fact that.*Maybe it was the winter coats\.$/);
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`the diagram can be moved with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/lp-v0");
    const card = page.locator("#diagram-player");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    await expect(card).toHaveAttribute("data-resting", "false");
    const model = card.frameLocator("iframe");
    const slider = model.getByRole("slider",{name:"Audience"});
    if (reducedMotion==="reduce") {
      await expect(slider).toHaveValue("50");
      await expect(model.locator("use.full")).toHaveCount(50);
    } else {
      await expect(slider).toHaveValue("100",{timeout:10000});
      await card.getByRole("button",{ name:"Pause diagram demo" }).click();
      const frozen = await slider.inputValue();
      await page.waitForTimeout(2100);
      await expect(slider).toHaveValue(frozen);
      await card.getByRole("button",{ name:"Play diagram demo" }).click();
      await expect(slider).toHaveValue("0",{timeout:9000});
    }
    await slider.press("End");
    await expect(card.getByRole("button", { name: "Play diagram demo" })).toBeVisible();
    await expect(model.locator("#echo")).toHaveText("1.2 s");
    await expect(slider).toHaveAttribute("aria-valuetext", /100 seats filled, 1.2 seconds/);
    await page.keyboard.press("Home");
    await expect(model.locator("#echo")).toHaveText("2.4 s");
    await card.getByRole("button",{ name:"Play diagram demo" }).click();
    await expect(slider).toHaveValue("100",{timeout:10000});
  });
}

test("the diagram accepts the first keystroke after edit and restores the text on reload", async ({ page }) => {
  await page.goto("/");
  const card = page.locator("#diagram-player");
  await card.scrollIntoViewIfNeeded();
  await card.locator(".prose h3").click();
  await page.keyboard.type("Checking the margin.");
  await expect(card.locator(".prose")).toContainText("Checking the margin.");
  await page.reload();
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator(".prose")).toContainText("Checking the margin.");
});

test("the diagram leaves room for just the playback control on a phone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const diagram = page.locator("#diagram-player");
  for (const width of [320, 360, 390, 393, 480]) {
    await page.setViewportSize({ width, height: 844 });
    await diagram.scrollIntoViewIfNeeded();
    await expect(diagram.locator("[data-rest]")).toBeHidden();
    const play = diagram.getByRole("button", { name: "Play diagram demo" });
    await expect(play).toBeVisible();
    await expect(diagram.getByRole("button",{ name:/edit this page|copy HTML/i })).toHaveCount(0);
    await expect.poll(async () => {
      const frame = await diagram.locator("iframe").boundingBox();
      const button = await play.boundingBox();
      return frame && button && button.y - (frame.y + frame.height);
    }).toBeGreaterThanOrEqual(8);
  }
});

test("Share opens on demand on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await openScene(page, "#together-player");
  const access = card.getByRole("button", { name: "General access" });
  await expect(access).toBeHidden();
  await card.getByRole("button", { name: "Share", exact: true }).click();
  await access.click();
  await card.getByRole("menuitem", { name: /Viewer/ }).click();
  await expect(card).toContainText("Ram is reading");
  await expect(access).toBeHidden();
  await expect(card.getByText("Ram is reading")).toBeInViewport();
});

test("without JavaScript every scene shows its finished page", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/lp-v0");
  await expect(page.locator("#top")).toHaveAttribute("data-look", "dusk");
  await expect(page.locator("#together-player").getByText("Try again at showtime.")).toBeVisible();
  await expect(page.locator("#rewind-player").getByText("With a full house, it lasted 1.2 seconds.")).toBeVisible();
  await expect(page.locator("#ask-ink-player .ai-removed")).toHaveCount(2);
  await expect(page.getByRole("link", {name:"play demo"})).toHaveAttribute("href", /demo-phone.*mp4$/);
  await expect(page.locator("#diagram-player [data-rest] svg").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test("examples switch, stay selected on a second click and step back for the visitor's words", async ({ page }) => {
  await page.goto("/lp-v0");
  const turn = page.locator("#your-turn");
  await turn.scrollIntoViewIfNeeded();
  const editor = turn.locator(".prose");
  const research = turn.getByRole("button", { name: "a research note" });
  const engineering = turn.getByRole("button", { name: "an engineering doc" });
  const journal = turn.getByRole("button", { name: "a journal entry" });
  const box = () => turn.locator(".prose, textarea").first().evaluate(node =>
    Math.round(node.getBoundingClientRect().top - node.closest("section")!.getBoundingClientRect().top));

  await research.click();
  await expect(editor.locator("h3")).toHaveText("A room with an echo");
  await expect(editor.locator(".math-render .katex")).toBeVisible();
  await expect(research).toHaveAttribute("aria-pressed", "true");
  await engineering.click();
  await expect(editor.locator("h3")).toHaveText("A delay you can hear");
  await expect(editor.locator("pre")).toContainText("y[n] = x[n]");
  await journal.click();
  await expect(editor.locator("h3")).toHaveText("The last ferry");
  await journal.click();
  await expect(editor.locator("h3")).toHaveText("The last ferry");
  await turn.getByRole("button", { name: "a blank page" }).click();
  await expect(editor).toHaveText("");
  await expect(journal).toHaveAttribute("aria-pressed", "false");

  // Once the page holds their words, even an edit to a start, the choices
  // step back without moving anything, and return when the page is empty.
  await research.click();
  const top = await box();
  await expect(editor).toBeFocused();
  await page.keyboard.type(" Ours was louder.");
  await expect(editor.locator("p").last()).toContainText("as long. Ours was louder.");
  await expect(research).toBeHidden();
  expect(await box()).toBe(top);
  await expect(editor).toContainText("Ours was louder.");
  await page.reload();
  await turn.scrollIntoViewIfNeeded();
  await expect(turn.locator(".prose")).toContainText("Ours was louder.");
  await expect(research).toBeHidden();
  await editor.locator("p").last().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await expect(research).toBeVisible();
  expect(await box()).toBe(top);
});

test("the public homepage shares a working social preview", async ({ page, request }) => {
  await page.goto("/");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "inkwrite");
  expect(image).toBe("https://inkwrite.page/lp-v0/opengraph-image.jpg");
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", image!);
  const asset = await request.get(new URL(image!).pathname);
  expect(asset.ok()).toBe(true);
  expect(asset.headers()["content-type"]).toContain("image/jpeg");
});

for (const width of [1440, 390]) {
  test(`the film plays only in view and remembers a pause at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/lp-v0");
    const demo = page.getByRole("figure", { name: "inkwrite demo" });
    const film = demo.locator("video");
    // Keep the main interaction in view on phones without crowding the name.
    const top=(await demo.boundingBox())!.y;
    if(width===390) expect(top).toBeLessThan(844*.46);
    else expect(top).toBeGreaterThan(844 / 2);
    await expect(film).toBeInViewport({ ratio: .4 });
    await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
    await expect(film).toHaveJSProperty("muted", true);
    await expect(film).toHaveAttribute("src", width === 390 ? /demo-phone/ : /demo\./);
    await page.evaluate(() => scrollTo(0, innerHeight * 2));
    await expect(film).toHaveJSProperty("paused", true);
    await page.evaluate(() => scrollTo(0, 0));
    await expect(film).toHaveJSProperty("paused", false);
    await demo.getByRole("button", {name:"Pause demo"}).press("Space");
    await expect(film).toHaveJSProperty("paused", true);
    await demo.getByRole("slider").press("End");
    await demo.getByRole("slider").press("Home");
    await expect(film).toHaveJSProperty("currentTime", 0);
    await page.evaluate(() => scrollTo(0, innerHeight * 2));
    await expect(film).not.toBeInViewport();
    await page.evaluate(() => scrollTo(0, 0));
    await expect(film).toBeInViewport();
    await expect(demo.getByRole("button", {name:"Play demo"})).toBeVisible();
    await demo.getByRole("button", {name:"diagram"}).click();
    await expect(demo.getByRole("button", {name:"diagram"})).toHaveAttribute("aria-current", "true");
    await expect(film).toHaveJSProperty("paused", false);
  });
}

for (const policy of ["reduced motion", "save data", "blocked autoplay"]) {
  test(`${policy} leaves a playable poster`, async ({ page }) => {
    if (policy === "reduced motion") await page.emulateMedia({ reducedMotion: "reduce" });
    if (policy === "save data") await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", { value: Object.assign(new EventTarget(), { saveData: true }) });
    });
    if (policy === "blocked autoplay") await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      let tapped = false;
      window.addEventListener("click", () => { tapped = true; }, true);
      HTMLMediaElement.prototype.play = function () {
        if (!tapped) return Promise.reject(new DOMException("Blocked", "NotAllowedError"));
        return play.call(this);
      };
    });
    await page.goto("/lp-v0");
    const demo = page.locator("figure[data-ready=true]");
    const film = demo.locator("video");
    const link = demo.getByRole("link", { name: "play demo" });
    await expect(link).toBeVisible();
    await expect(film).toHaveJSProperty("paused", true);
    if (policy === "blocked autoplay") await expect(film).toHaveAttribute("src", /mp4$/);
    else await expect(film).not.toHaveAttribute("src");
    const height = await demo.evaluate(e => e.getBoundingClientRect().height);
    await link.click();
    await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
    await expect(link).toBeHidden();
    if (policy === "save data") await expect(film).toHaveAttribute("src", /demo-low/);
    expect(await demo.evaluate(e => e.getBoundingClientRect().height)).toBe(height);
  });
}

test("a tap before hydration starts the phone film inline", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/_next/**/*.js*", route => route.abort());
  await page.goto("/lp-v0");
  const film = page.locator("figure video");
  await page.getByRole("link", { name: "play demo" }).click();
  await expect(film).toHaveAttribute("src", /demo-phone/);
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await expect(film).toHaveJSProperty("controls", true);
});

test("Ink jumps when pressed and comes to rest, and stays still with reduced motion", async ({ page }) => {
  await page.goto("/lp-v0");
  const ink = page.locator('main > section').first().locator('div[aria-hidden="true"]:has(> svg [data-eyes])');
  const height = () => ink.locator("svg").evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42);
  // The top of the jump, however late the first look at it comes.
  const peak = () => ink.locator("svg").evaluate(async el => {
    let top = 0;
    for (const end = performance.now() + 600; performance.now() < end;) {
      top = Math.min(top, new DOMMatrix(getComputedStyle(el).transform).m42);
      await new Promise(requestAnimationFrame);
    }
    return top;
  });
  await expect.poll(async () => { await ink.click(); return peak(); }).toBeLessThan(-20);
  const moving = () => ink.evaluate(el => el.getAnimations({ subtree: true }).length);
  await expect.poll(height).toBe(0);
  // The droplets land a little after Ink does.
  await expect.poll(moving).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ink.click();
  expect(await moving()).toBe(0);
});

test("the name fades in wet, then dries to its own lettering", async ({ page }) => {
  await page.goto("/lp-v0");
  const name = page.getByRole("heading", { level: 1, name: "inkwrite" });
  await expect(page.locator("#top")).toHaveAttribute("data-name", "go");
  const running = () => name.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === "running").length);
  await expect.poll(running).toBe(0);
  // Only the dry lettering is left, over the same letters the wet ink covered.
  await expect(name.getByRole("img", { name: "inkwrite" })).toBeVisible();
  await expect(name.locator("svg").last()).toHaveCSS("opacity", "0");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(name).toBeVisible();
  expect(await running()).toBe(0);
});

test("the name still appears when its lettering is slow or never loads", async ({ page }) => {
  await page.route(/Syahi.*woff2/, () => {});
  await page.goto("/lp-v0", { waitUntil: "commit" });
  await expect(page.locator("#top")).toHaveAttribute("data-name", "go", { timeout: 4000 });
  await expect(page.locator("#name + p")).toHaveCSS("opacity", "1");
});

for (const width of [1440, 768, 390, 320]) {
  test(`day and night share an aligned layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?look=press");
    const top = page.locator("#top");
    const night = page.getByRole("button", { name: "Switch to night mode" });
    await expect(night).toBeVisible();
    await expect(page.locator("#sketch")).toContainText("Type /draw to sketch");
    await expect(page.locator("#faq + #your-turn")).toHaveCount(1);
    const checkLayout = async () => {
      await page.evaluate(() => document.fonts.ready);
      const edges = await page.locator("#sketch-player, #diagram-player, #together-player, #rewind-player, #ask-ink-player, #draft-page").evaluateAll(cards =>
        cards.map(card => {
          const section = card.closest("section")!;
          const title = section.querySelector("h2")!;
          const heading = title.getBoundingClientRect();
          const lead = section.querySelector("p")!.getBoundingClientRect();
          const box = card.getBoundingClientRect();
          return [heading.left, box.left, box.right, lead.left, lead.top-heading.bottom, box.top-lead.bottom,
            Number(getComputedStyle(title).fontFamily.includes("Syahi Dry"))];
        }));
      expect(edges).toHaveLength(6);
      for (const [heading,,,lead,gap,space,dry] of edges) {
        expect(heading).toBe(lead);
        expect(gap).toBe(12);
        expect(space).toBe(width <= 770 ? 28 : 32);
        expect(dry).toBe(1);
      }
      for (const [heading, left, right] of edges) {
        expect(left).toBe(heading);
        expect(left).toBe(edges[0][1]);
        expect(right).toBe(edges[0][2]);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    };
    await checkLayout();
    await night.click();
    await expect(top).toHaveAttribute("data-look", "dusk");
    await checkLayout();
    await page.getByRole("button", { name: "Switch to day mode" }).click();
    await expect(top).toHaveAttribute("data-look", "press");
  });
}

for (const width of [390, 1440]) {
  test(`navigation only appears on the way back up at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto("/");
    const header = page.locator("#top > header");
    await expect(header).toBeHidden();
    await page.locator("#rewind").evaluate(el => el.scrollIntoView());
    await expect(header).toBeHidden();
    await page.mouse.wheel(0,-80);
    await expect(header).toBeVisible();
    await page.mouse.wheel(0,80);
    await expect(header).toBeHidden();
    await page.evaluate(() => scrollTo(0,document.body.scrollHeight));
    await expect(header).toBeHidden();
    await page.mouse.wheel(0,-80);
    await expect(header).toBeVisible();
    await page.evaluate(() => scrollTo(0,0));
    await expect(header).toBeHidden();
  });
}

test("the pitch, plans, FAQ and contact details lead to a last hands-on draft", async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto("/?look=press");
  await expect(page).toHaveTitle("inkwrite");
  await expect(page.locator("meta[name=description]")).toHaveAttribute("content", "the best writing experience on the internet.");
  await expect(page.locator("#name + p")).toHaveText("an editor for explaining your ideas and expressing your thoughts");
  await expect(page.locator("main > section:last-of-type")).toHaveId("your-turn");
  const pricing = page.locator("#pricing");
  await page.locator("#together").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0,-80);
  await page.locator("#top > header").getByRole("link", {name:"pricing"}).click();
  await expect(pricing).toBeInViewport();
  await expect(pricing.locator("article").first()).toContainText(/free.*one workspace.*up to 3 team members/i);
  await expect(pricing.getByRole("link",{name:"talk to us"})).toHaveAttribute("href",/^mailto:hi@inkwrite\.page/);
  await expect(page.locator("#top > header")).toBeHidden();
  await page.mouse.wheel(0,-80);
  await page.locator("#top > header").getByRole("link", {name:"questions"}).click();
  await expect(page.getByRole("heading", {name:"questions", exact:true})).toBeInViewport();
  const first = page.locator("#faq details").first();
  await first.locator("summary").press("Enter");
  await expect(first.locator("p")).toBeVisible();
  await first.locator("summary").press("Enter");
  await expect(first.locator("p")).toBeHidden();
  const footer = page.locator("#footer");
  await expect(footer).toContainText("© 2026 Phailao Labs Inc");
  await expect(footer.locator("nav a svg")).toHaveCount(4);
  await expect(footer.getByRole("link",{name:"hi@inkwrite.page"})).toHaveAttribute("href","mailto:hi@inkwrite.page");
  await expect(footer.getByRole("link",{name:"terms"})).toHaveAttribute("href","/terms");
});

test("a visitor can pause and resume the drawing in mid-stroke", async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  const card = await openScene(page, "#sketch-player");
  const strokes = card.locator("path[stroke-dashoffset]");
  await expect(strokes.first()).toBeVisible({timeout:12000});
  await card.getByRole("button",{name:"Pause sketch demo"}).click();
  const at = () => strokes.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("stroke-dashoffset")));
  const frozen = await at();
  // Measure the toolbar itself. The rotated sheet behind it overhangs by design.
  const bounds = await card.boundingBox();
  const toolbar = await card.locator("div:has(> b)").boundingBox();
  expect(toolbar!.x).toBeGreaterThan(bounds!.x);
  expect(toolbar!.x + toolbar!.width).toBeLessThan(bounds!.x + bounds!.width);
  expect(toolbar!.x + toolbar!.width / 2).toBeCloseTo(bounds!.x + bounds!.width / 2, 0);
  await page.waitForTimeout(460);
  expect(await at()).toEqual(frozen);
  await card.getByRole("button",{name:"Play sketch demo"}).click();
  await expect.poll(at).not.toEqual(frozen);
  await expect(strokes).toHaveCount(7,{timeout:9000});
});

test("Ink's playback makes real decisions that a visitor can undo", async ({page}) => {
  const card = await openScene(page, "#ask-ink-player");
  await expect(card.getByRole("button",{name:"Undo",exact:true})).toBeVisible({timeout:15000});
  await expect(card.getByRole("button",{name:"Pause Ask Ink demo"})).toBeVisible();
  await expect(card.locator(".ai-removed")).toHaveCount(2,{timeout:11000});
  await expect(card.getByRole("button",{name:"Undo",exact:true})).toBeVisible({timeout:8000});
  await card.getByRole("button",{name:"Undo",exact:true}).click();
  await expect(card.locator(".ai-removed")).toHaveText("Maybe it");
  await card.getByRole("button",{name:"Accept",exact:true}).click();
  await expect(card.getByRole("status")).toContainText("Both changes are in");
});

test("reduced motion leaves all five demos at a useful still until explicitly played", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  for (const id of ["sketch","diagram","together","rewind","ask-ink"]) {
    const card=page.locator(`#${id}-player`);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-ready","true");
    await expect(card.getByRole("button",{name:/^Play .* demo/})).toBeVisible();
  }
  await expect(page.locator("#sketch-player path[stroke-dashoffset='0']")).toHaveCount(7);
  await expect(page.locator("#rewind-player input")).toHaveValue("3");
  await expect(page.locator("#ask-ink-player .ai-removed")).toHaveCount(2);
});

for (const [label,block] of [["Math",".math-editor"],["Table","table"],["Draw",".drawing-stage"]] as const) {
  test(`a blank draft can start with ${label} on a phone`, async ({page}) => {
    await page.setViewportSize({width:390,height:844});
    await page.goto("/?look=press");
    const turn = page.locator("#your-turn");
    await turn.scrollIntoViewIfNeeded();
    const tools = turn.getByRole("group",{name:"Insert a block"});
    await tools.getByRole("button",{name:label}).click();
    await expect(turn.locator(block).first()).toBeVisible();
    if (label === "Table") {
      const prompts = await turn.locator("table p").evaluateAll(cells =>
        cells.map(cell => getComputedStyle(cell,"::before").content));
      expect(prompts.every(prompt => prompt === "none" || prompt === "normal")).toBe(true);
    }
    await expect(tools).toBeHidden();
  });
}

test("mobile review keeps the selected version and the Ink controls reachable", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/?look=dusk");
  const history = page.locator("#rewind-player");
  await history.scrollIntoViewIfNeeded();
  await expect(history.locator(".cloud-version[aria-pressed=true]")).toBeInViewport({ratio:.99});
  await history.getByRole("button",{name:"Restore this version"}).click();
  await expect(history.getByRole("button",{name:"Restore for everyone"})).toBeInViewport({ratio:.99});
  await history.getByRole("button",{name:"Restore for everyone"}).click();
  await history.getByRole("button",{name:"Version history"}).click();
  await expect(history.locator(".cloud-version[aria-pressed=true]")).toBeInViewport({ratio:.99});
  const review = page.locator("#ask-ink-player");
  await review.scrollIntoViewIfNeeded();
  await review.getByRole("button",{name:"Refine"}).click();
  await expect(review.getByText("Can you tighten the conclusion?")).toBeVisible();
  await expect(review.getByRole("textbox",{name:"Sample follow-up"})).toBeFocused();
  await review.getByRole("button",{name:"Close Ink"}).click();
  await review.getByRole("button",{name:"Review individual changes"}).click();
  await review.getByRole("button",{name:"Next change"}).click();
  await review.getByRole("button",{name:"Reject change"}).click();
  await review.getByRole("button",{name:"Undo decision"}).click();
  await expect(review.locator(".ai-removed")).toHaveCount(2);
});

test("the footer continues the draft and returning does not clone or overwrite the file", async ({page}) => {
  await writeInLandingDraft(page, "Under the balcony");
  await page.locator("#footer").getByRole("link",{name:"start writing"}).click();
  await page.waitForURL("**/playground");
  const doc = page.locator(".prose");
  await expect(doc).toHaveText("Under the balcony");
  const id = await page.evaluate(() => sessionStorage.getItem("wavmo.current"));
  expect(id).toBeTruthy();
  await doc.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" at noon");
  await expect(doc).toHaveText("Under the balcony at noon");
  await page.goto("/");
  await page.locator("#your-turn").scrollIntoViewIfNeeded();
  await page.getByRole("button",{name:"open in inkwrite"}).click();
  await page.waitForURL("**/playground");
  expect(await page.evaluate(() => sessionStorage.getItem("wavmo.current"))).toBe(id);
  await expect(doc).toHaveText("Under the balcony at noon");
});

for (const width of [390, 1440]) {
  test(`scroll focus follows the tour in both directions at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto("/");
    for (const id of ["sketch","diagram","together","rewind","ask-ink","rewind"]) {
      const section = page.locator("#"+id);
      await section.evaluate(el => el.scrollIntoView({block:"center"}));
      await expect(section).toHaveAttribute("data-feature","active");
      const group = section.locator("div:has(> h2)").first();
      await expect(group).toHaveCSS("opacity","1");
      await expect(page.locator('[data-feature="dim"] > div:has(> h2)')).toHaveCount(4);
      await expect(page.locator('[data-feature="dim"] > div:has(> h2)').first()).toHaveCSS("opacity","0.3");
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    for (const group of await page.locator("[data-feature] > div:has(> h2)").all()) {
      await expect(group).toHaveCSS("opacity","1");
      await expect(group).toHaveCSS("scale","none");
    }
  });
}

test("the model can be reused in a fresh HTML block",async ({page,context})=>{
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/");
  const card=page.locator("#diagram-player");
  await card.scrollIntoViewIfNeeded();
  await card.locator(".prose h3").click();
  await card.getByRole("button",{name:"Edit HTML"}).click();
  await card.getByRole("button",{name:"Copy HTML"}).click();
  await expect.poll(() => page.evaluate(()=>navigator.clipboard.readText())).toContain("const emptyHall = 2.4");
  const html=await page.evaluate(()=>navigator.clipboard.readText());
  expect(html).not.toMatch(/base64|hallReady|postMessage|hallDrag/);
  await page.goto("/playground?start=blank");
  const doc=page.locator(".prose");
  await expect(doc).toBeFocused();
  await page.keyboard.type("/html");
  await page.keyboard.press("Enter");
  const input=page.getByRole("textbox",{name:"HTML source"});
  await input.fill(html);
  await input.press("Control+Enter");
  const model=doc.frameLocator("iframe");
  await expect(model.locator("#echo")).toHaveText("2.4 s");
  await model.getByRole("slider").press("End");
  await expect(model.locator("#echo")).toHaveText("1.2 s");
});

test("compact navigation leaves writing to the last section and accepts the first key",async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await page.locator("#sketch").evaluate(section=>section.scrollIntoView({block:"start"}));
  await expect(page.locator("header nav a")).toHaveText(["pricing","questions"]);
  const turn = page.locator("#your-turn");
  await turn.evaluate(section=>section.scrollIntoView({block:"start"}));
  await turn.locator(".prose").click();
  await page.keyboard.type("The first sentence.");
  await expect(page.locator("#your-turn .prose")).toHaveText("The first sentence.");
  await expect(page.locator("#your-turn .prose")).toBeInViewport();
});

for (const width of [1440,390]) {
  test(`Edit HTML reveals clean, editable source at ${width}px`,async ({page})=>{
    await page.setViewportSize({width,height:844});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/");
    const card = page.locator("#diagram-player");
    await card.scrollIntoViewIfNeeded();
    await card.locator(".prose h3").click();
    const edit=card.getByRole("button",{name:"Edit HTML"});
    await expect(edit).toHaveCSS("opacity","1");
    const text=await card.locator(".prose > p").first().boundingBox();
    expect((await edit.boundingBox())!.y).toBeGreaterThan(text!.y+text!.height+5);
    await edit.click();
    const input=card.getByRole("textbox",{name:"HTML source"});
    await expect(input).toBeInViewport({ratio:.95});
    const source=await input.inputValue();
    expect(source).not.toMatch(/base64|hallReady|postMessage|hallDrag/);
    await input.fill(source.replace("emptyHall = 2.4","emptyHall = 4"));
    await expect(card.frameLocator("iframe").locator("#echo")).toHaveText("4.0 s");
    await expect(card.locator("[data-transport]")).toHaveCount(0);
    await input.fill(source);
    await expect(card.getByRole("button", {name:"Play diagram demo"})).toBeVisible();
  });

  test(`your turn keeps the last line and the drawing in view at ${width}px`,async ({page})=>{
    await page.setViewportSize({width,height:844});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/");
    const turn=page.locator("#your-turn");
    await turn.evaluate(el=>el.scrollIntoView({block:"center"}));
    await turn.getByRole("button", {name:"an engineering doc"}).click();
    const doc=turn.locator(".prose");
    await expect(doc.locator("pre")).toBeVisible();
    await expect(doc.locator("p").last()).toBeInViewport({ratio:.99});
    await turn.getByRole("button", {name:"a blank page"}).click();
    await doc.click();
    await page.keyboard.type("A garden at dusk.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/draw");
    await page.keyboard.press("Enter");
    await expect(doc.locator(".drawing-stage")).toBeInViewport({ratio:.98});
    await expect(doc.locator("p").first()).toBeInViewport({ratio:.99});
    await expect(doc.locator("p").first()).toHaveText("A garden at dusk.");
  });
}
