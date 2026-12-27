// Self-contained for the pre-paint script and the hydrated plane.
export function edition() {
	const pinned = new URLSearchParams(location.search).get("look");
	if (pinned === "press" || pinned === "dusk") return pinned;
	const hour = new Date().getHours();
	return hour >= 6 && hour < 18 ? "press" : "dusk";
}
