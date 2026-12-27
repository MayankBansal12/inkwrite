import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Asia/Kolkata", reducedMotion: "reduce" });

for (const [time, from, to] of [
	["05:59", "dusk", "press"],
	["16:59", "press", "press"],
	["17:59", "press", "dusk"],
]) {
	test(`local clock at ${time} moves from ${from} to ${to}`, async ({
		page,
	}) => {
		await page.clock.install({ time: new Date(`2026-12-28T${time}:00+05:30`) });
		await page.goto("/");
		await expect(page.locator("#top")).toHaveAttribute("data-look", from);
		await expect(page.locator("video[data-live]")).toHaveCount(1);
		await page.clock.fastForward(60000);
		await expect(page.locator("#top")).toHaveAttribute("data-look", to);
	});
}

test("plane switches both ends without remounting the demo, and keeps the override on reload", async ({
	page,
}) => {
	await page.goto("/?look=press");
	const plane = page.getByRole("button", {
		name: "Switch between day and night",
	});
	const footer = page.locator("#footer");
	const art = () =>
		footer.evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
	const video = await page.locator("video").elementHandle();
	await footer.scrollIntoViewIfNeeded();
	await expect.poll(art).toContain("footer-thread.webp");
	await plane.focus();
	await plane.press("Enter");
	await expect(page.locator("#top")).toHaveAttribute("data-look", "dusk");
	await expect.poll(art).toContain("footer-glass.webp");
	expect(await video?.evaluate((el) => el.isConnected)).toBe(true);
	await expect(page).toHaveURL(/look=dusk/);
	await page.reload();
	await expect(page.locator("#top")).toHaveAttribute("data-look", "dusk");
	await plane.press("Space");
	await expect(page.locator("#top")).toHaveAttribute("data-look", "press");
	expect(
		await plane.evaluate((el) => el.getAnimations({ subtree: true }).length),
	).toBe(0);
});

test.describe("phone", () => {
	test.use({
		hasTouch: true,
		viewport: { width: 390, height: 844 },
		reducedMotion: "no-preference",
	});
	test("the paper plane switches in both directions by touch", async ({
		page,
	}) => {
		await page.goto("/textures?look=dusk");
		const plane = page.getByRole("button", {
			name: "Switch between day and night",
		});
		await plane.tap();
		await expect(page.locator("#top")).toHaveAttribute("data-look", "press");
		await plane.tap();
		await expect(page.locator("#top")).toHaveAttribute("data-look", "dusk");
		await expect(
			page.getByRole("figure", { name: "Inkwrite demo" }),
		).toBeVisible();
	});
});
