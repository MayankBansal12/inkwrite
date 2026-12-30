// Shared by the pre-paint script and the plane. Only an explicit day
// selection in the URL overrides the night edition.
export function edition() {
	return new URLSearchParams(location.search).get("look") === "press" ? "press" : "dusk";
}
