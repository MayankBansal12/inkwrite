import { expect, test, type Locator, type Page } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.locator("#your-turn").scrollIntoViewIfNeeded();
});

async function stroke(page: Page, surface: Locator) {
  await expect(surface).toBeVisible();
  const box = (await surface.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 54);
  await page.mouse.down();
  await page.mouse.move(box.x + 165, box.y + 130, { steps: 6 });
  await page.mouse.up();
}

async function expectSketch(page: Page) {
  await page.waitForURL("**/playground");
  const image = page.locator(".drawing-node img");
  await expect(image).toBeVisible({ timeout: 15000 });
  await page.reload();
  await expect(image).toBeVisible({ timeout: 15000 });
}

test("opening a draft during preview decoding keeps the drawing", async ({ page }) => {
  const turn = page.locator("#your-turn");
  await turn.getByRole("button", { name: "Draw", exact: true }).click();
  await turn.evaluate(node => node.scrollIntoView({ block: "end" }));
  await expect(turn.locator(".drawing-paper")).toBeVisible();
  await expect(turn.locator(".first-stroke")).toHaveCount(0);
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (!this.src.startsWith("data:image/svg")) return decode.call(this);
      sessionStorage.setItem("decoding-sketch", "true");
      return new Promise<void>(() => {});
    };
  });
  await stroke(page, turn.locator(".drawing-paper"));
  await turn.locator("[data-open-draft]").click();
  await expectSketch(page);
  expect(await page.evaluate(() => sessionStorage.getItem("decoding-sketch"))).toBe("true");
  const file = await page.evaluate(() => sessionStorage.getItem("wavmo.current"));
  expect(file).toBeTruthy();
  await page.goto("/");
  await turn.scrollIntoViewIfNeeded();
  await expect(turn.locator(".drawing-node img")).toBeVisible({ timeout: 15000 });
  await turn.locator("[data-open-draft]").click();
  await page.waitForURL("**/playground");
  expect(await page.evaluate(() => sessionStorage.getItem("wavmo.current"))).toBe(file);
});

test("the first stroke travels with the draft before the drawing engine loads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const turn = page.locator("#your-turn");
  const draw = turn.getByRole("button", { name: "Draw", exact: true });
  await expect(draw).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let loading = true;
  await page.route("**/*.js*", async route => {
    if (loading) await gate;
    await route.continue();
  });
  try {
    await draw.click();
    const ink = turn.locator(".first-stroke");
    await stroke(page, ink);
    await expect(ink.locator("polyline")).toBeVisible();
    loading = false;
    await turn.locator("[data-open-draft]").click();
    await expectSketch(page);
  } finally {
    release();
  }
});

test("an equation marked saved survives reload while its source is focused", async ({ page }) => {
  const turn = page.locator("#your-turn");
  await turn.getByRole("button", { name: "Math", exact: true }).click();
  const source = turn.getByLabel("LaTeX source");
  await source.fill("x+42");
  await expect(source).toBeFocused();
  await expect.poll(() => page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem("wavmo.lp.draft")!);
    return draft.doc.content[0].attrs?.latex;
  })).toBe("x+42");
  await expect(turn).not.toHaveAttribute("data-unsaved");
  await page.reload();
  await turn.scrollIntoViewIfNeeded();
  await expect(turn.locator(".math-render .katex")).toBeVisible();
  await turn.locator(".math-render").click();
  await expect(source).toHaveValue("x+42");
});
