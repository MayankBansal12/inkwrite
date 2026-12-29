import { useSyncExternalStore } from "react";

// The landing page's switch also works before the React islands hydrate.
function subscribe(update: () => void) {
  const observer = new MutationObserver(update);
  const page = document.getElementById("top");
  if (page) observer.observe(page, { attributeFilter: ["data-look"] });
  return () => observer.disconnect();
}

export function useProductTheme() {
  return useSyncExternalStore(subscribe,
    () => document.getElementById("top")?.dataset.look === "dusk" ? "Dark" : "Light",
    () => "Light");
}
