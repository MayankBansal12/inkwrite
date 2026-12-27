import { expect, test, type Page } from "@playwright/test";

for (const width of [1280, 390]) {
  test(`Start writing opens the editable sample and resumes edits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(page.locator("h1").getByRole("img", { name: "inkwrite" })).toBeVisible();
    const hero = page.locator('section[aria-labelledby="name"]');
    await expect(hero.locator("[data-eyes]")).toHaveCount(1);
    const start = page.getByRole("main").getByRole("link", { name: "start writing" });
    const destination = await start.getAttribute("href");
    expect(["/docs", "/playground"]).toContain(destination);
    await expect(page.locator(`a[href="${destination}"]`)).toHaveCount(3);
    async function startLocally() {
      await start.click();
      if (destination === "/docs") {
        await expect(page.getByRole("textbox", {name:"Email address"})).toBeVisible();
        await expect(page.locator('input[type="password"]')).toHaveCount(0);
        await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
        await page.getByText("More options").click();
        await expect(page.getByRole("link", {name:"GitHub"})).toBeVisible();
        await expect(page.getByRole("link", {name:"Apple"})).toBeVisible();
        await page.getByRole("link", {name:/Try the playground/}).click();
      }
    }
    await startLocally();
    await expect(page).toHaveURL(/\/playground$/);
    const title = page.locator(".prose h1");
    await expect(title).toHaveText("Welcome to Inkwrite", { timeout: 20000 });
    await expect(page.getByRole("button", { name: "Inkwrite", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ask Ink" }).locator(".ink-mascot")).toBeVisible();
    await expect(title).toBeInViewport();
    await title.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" today");
    await expect(title).toHaveText("Welcome to Inkwrite today");
    await page.goto("/");
    await startLocally();
    await expect(title).toHaveText("Welcome to Inkwrite today");
  });
}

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
  await page.goto("/lp-v0");
  await page.locator("#your-turn textarea:visible, #your-turn .prose:visible").first().click();
  await page.keyboard.type(text);
  // The editor takes over from the plain field without losing a key.
  await page.waitForFunction(() => (window as { __pen?: { live: boolean } }).__pen?.live);
  await expect(page.locator("#your-turn .prose")).toHaveText(text);
}

test("write in the landing draft, then open in inkwrite: same words, same look", async ({ page }) => {
  await writeInLandingDraft(page, "Travel light, write often.");
  await page.getByRole("button", { name: /open in inkwrite/ }).click();
  await page.waitForURL("**/playground");
  const editor = page.locator(".prose");
  await expect(editor).toHaveText("Travel light, write often.");
  await expect(page.locator("[data-theme]").first()).toHaveAttribute("data-theme", "Sepia");
  await expect(editor.locator("p").first()).toHaveCSS("font-family", /Lora/);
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

test("write together: what the link allows decides what Sam can do", async ({ page }) => {
  const card = await openScene(page, "#together-player");
  const line = card.getByText("Lower it over the notebook.");
  const comment = card.getByText("Does that get rid of the glare?");
  await expect(card.getByText("Sign-in required")).toBeVisible();
  await expect(line).toBeVisible();
  const height = await card.evaluate(node => (node as HTMLElement).offsetHeight);

  await card.getByRole("radio", { name: /Viewer/ }).check();
  await expect(line).toBeHidden();
  await expect(comment).toBeHidden();
  await expect(card).toContainText("A viewer sees the page");
  expect(await card.evaluate(node => (node as HTMLElement).offsetHeight)).toBe(height);
  await card.getByRole("radio", { name: /Commenter/ }).check();
  await expect(comment).toBeVisible();
  await expect(line).toBeHidden();
  await card.getByRole("radio", { name: /Editor/ }).check();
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

test("rewind finds the lost line, restores it, and undoes the restore", async ({ page }) => {
  const card = await openScene(page, "#rewind-player");
  const lost = card.getByText("I give up after a line or two.");
  const slider = card.getByRole("slider");
  // The opening replay goes back to the last version that had the line.
  await expect(slider).toHaveValue("3", { timeout: 10000 });
  await expect(lost).toBeVisible();

  await card.getByRole("button", { name: "Latest" }).click();
  await expect(card).toContainText("No more glare.");
  await expect(lost).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Restore this version" })).toBeDisabled();

  await slider.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", "Version 4 of 7, 4:31 pm, Mira");
  await expect(lost).toBeVisible();
  await card.getByRole("button", { name: "Restore this version" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "Version 8 of 8, Just now, You");
  await expect(lost).toBeVisible();
  await card.getByRole("button", { name: "Undo restore" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "Version 4 of 7, 4:31 pm, Mira");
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
  await expect(slider).toHaveAttribute("aria-valuetext", "Version 8 of 8, Just now, You");
  await expect(card.locator("p")).toHaveText(shown);
  // Another earlier version can still be restored afterwards.
  await slider.fill("0");
  await card.getByRole("button", { name: "Restore this version" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "Version 9 of 9, Just now, You");
});

test("ask ink: take one change, keep the other, undo, and start over", async ({ page }) => {
  const card = await openScene(page, "#ask-ink-player");
  const paragraph = card.locator("p").first();
  await card.getByRole("button", { name: "Apply" }).click();
  await expect(paragraph.locator("del")).toHaveText("Maybe ");
  await card.getByRole("button", { name: "Reject" }).click();
  await expect(paragraph).toHaveText("The lamp is lower now, so the light falls on the page instead of the screen. Maybe I'll write every night.");
  await expect(card.getByRole("status")).toContainText('you kept your "Maybe"');
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(paragraph.locator("del")).toHaveText("Maybe ");
  await card.getByRole("button", { name: "Apply" }).click();
  await expect(paragraph).toContainText("screen. I'll write every night.");
  await card.getByRole("button", { name: "Start over" }).click();
  await expect(paragraph.locator("del")).toHaveCount(2);
  await card.getByRole("button", { name: "Discard all" }).click();
  await expect(paragraph).toHaveText(/^So now the lamp is lower.*Maybe I'll write every night\.$/);
});

test("the lamp can be moved without opening the editor", async ({ page }) => {
  await page.goto("/lp-v0");
  const card = page.locator("#lamp-player");
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute("data-time", "3150", { timeout: 30000 });
  await expect(card).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(card).toHaveAttribute("data-resting", "false");
  const model = card.frameLocator("iframe");
  await expect(model.getByText("drag the lamp")).toBeVisible({ timeout: 15000 });
  await model.getByRole("slider").focus();
  await page.keyboard.press("Home");
  await expect(model.getByText("262", { exact: false }).first()).toBeVisible();
});

test("without JavaScript every scene shows its finished page", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/lp-v0");
  await expect(page.locator("#together-player").getByText("Lower it over the notebook.")).toBeVisible();
  await expect(page.locator("#rewind-player").getByText("I give up after a line or two.")).toBeVisible();
  await expect(page.locator("#ask-ink-player del")).toHaveCount(2);
  await expect(page.getByRole("link", {name:"play demo"})).toHaveAttribute("href", /demo-phone.*mp4$/);
  await expect(page.locator("#lamp-player .katex").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test("three ways to start switch, toggle off, and step back for the visitor's words", async ({ page }) => {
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
  await expect(editor).toHaveText("");
  await expect(journal).toHaveAttribute("aria-pressed", "false");

  // Once the page holds their words, even an edit to a start, the choices
  // step back without moving anything, and return when the page is empty.
  await research.click();
  const top = await box();
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("Ours was louder.");
  await expect(research).toBeHidden();
  expect(await box()).toBe(top);
  await expect(editor).toContainText("Ours was louder.");
  await page.reload();
  await turn.scrollIntoViewIfNeeded();
  await expect(turn.locator(".prose")).toContainText("Ours was louder.");
  await expect(research).toBeHidden();
  await turn.locator(".prose").click();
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
    const demo = page.getByRole("figure", { name: "Inkwrite demo" });
    const film = demo.locator("video");
    // The name has the first screen: the film starts below its middle.
    expect((await demo.boundingBox())!.y).toBeGreaterThan(844 / 2);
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
    await demo.getByRole("button", {name:"rewind"}).click();
    await expect(demo.getByRole("button", {name:"rewind"})).toHaveAttribute("aria-current", "true");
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
