import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Asia/Kolkata", reducedMotion: "reduce" });

for (const width of [390, 1440]) {
	test(`the overscroll canvas matches both ends of each edition at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto("/");
		const canvas = async (color: string) => {
			await expect(page.locator("html")).toHaveCSS("background-color", color);
			await expect(page.locator("body")).toHaveCSS("background-color", color);
		};
		const midnight = "rgb(16, 14, 32)";
		const paper = "rgb(251, 241, 218)";
		const coast = "rgb(24, 34, 96)";
		await canvas(midnight);
		await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
		await expect(page.locator("#footer small")).toBeInViewport();
		await canvas(midnight);
		await page.evaluate(() => scrollTo(0, 0));
		await page.getByRole("button", { name: "Switch to day mode" }).click();
		await canvas(paper);
		await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
		await expect(page.locator("#footer small")).toBeInViewport();
		await canvas(coast);
		await page.evaluate(() => scrollTo(0, 0));
		await canvas(paper);
	});
}

for (const time of ["05:59", "12:00", "17:59"]) {
	test(`night stays the default at ${time} local time`, async ({ page }) => {
		await page.clock.install({ time: new Date(`2026-12-28T${time}:00+05:30`) });
		await page.goto("/");
		const top = page.locator("#top");
		await expect(top).toHaveAttribute("data-look", "dusk");
		await page.clock.fastForward(60_000);
		await expect(top).toHaveAttribute("data-look", "dusk");
	});
}

test("the plane switches both ends without remounting the demo and keeps the selection on reload", async ({
	page,
}) => {
	await page.goto("/");
	const day = page.getByRole("button", { name: "Switch to day mode" });
	const night = page.getByRole("button", { name: "Switch to night mode" });
	const top = page.locator("#top");
	const art = page.locator("#footer picture:visible img");
	const video = await page.locator("video").elementHandle();
	await expect(art).toHaveAttribute("src", "/textures/footer-glass.webp");
	await day.press("Enter");
	await expect(top).toHaveAttribute("data-look", "press");
	await expect(art).toHaveAttribute("src", "/textures/footer-coast.webp");
	expect(await video?.evaluate((el) => el.isConnected)).toBe(true);
	await expect(page).toHaveURL(/look=press/);
	await page.reload();
	await expect(top).toHaveAttribute("data-look", "press");
	await night.press("Space");
	await expect(top).toHaveAttribute("data-look", "dusk");
	await expect(art).toHaveAttribute("src", "/textures/footer-glass.webp");
	expect(
		await day.evaluate((el) => el.getAnimations({ subtree: true }).length),
	).toBe(0);
});

test.describe("phone", () => {
	test.use({
		hasTouch: true,
		viewport: { width: 390, height: 844 },
		reducedMotion: "no-preference",
	});
	test("the paper plane switches in both directions by touch", async ({ page }) => {
		await page.goto("/textures");
		await page.getByRole("button", { name: "Switch to day mode" }).tap();
		await expect(page.locator("#top")).toHaveAttribute("data-look", "press");
		await page.getByRole("button", { name: "Switch to night mode" }).tap();
		await expect(page.locator("#top")).toHaveAttribute("data-look", "dusk");
		await expect(page.getByRole("figure", { name: "inkwrite demo" })).toBeVisible();
	});
});
