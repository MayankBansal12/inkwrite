import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./fonts.css";
import "@/editor/styles.css";

export const metadata: Metadata = {
  title: "inkwrite",
  metadataBase: new URL("https://inkwrite.page"),
  icons: { icon: { url: "/ink-tab.svg", type: "image/svg+xml", sizes: "any" } },
  description: "the best writing experience on the internet.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <head>
        <style>{".prose::highlight(inkwrite-passage) { background-color:color-mix(in srgb,var(--accent) 22%, transparent); }"}</style>
      </head>
      <body>
        <div id="root">{children}</div>
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  );
}
