import type { Metadata } from "next";
import { RestingPage } from "./RestingPage";
// Each client island in its own chunk (Islands.tsx), each inside a Guard from
// a module of its own (Guard.tsx), so a failed island chunk is caught outside it.
import { Header, Hero, YourTurn, Player, Together, Rewind, AskInk, Ending, Ambient, Entrances } from "./Islands";
import { Guard, InlineFonts } from "./Guard";
import { firstScript, penScript } from "./pen";
// The islands' styles, imported here too so they ship in the page's own
// stylesheet: one render-blocking request instead of one per island chunk,
// which on a slow connection each wait their turn for a socket.
import "./writing.module.css";
import "./header.module.css";
import "./hero.module.css";
import "./demo.module.css";
import "./footer.module.css";
import "./player.module.css";
import "./scene.module.css";
import "./ambient.module.css";
import "./turn.module.css";
import "./ending.module.css";
import "./rest.module.css";
import moment from "./moment.module.css";
import styles from "./page.module.css";

import { Sketch } from "./Sketch";
import { Plans } from "./Plans";
import { Footer } from "./Footer";

const title = "inkwrite";
const description = "the best writing experience on the internet.";
// Next serves the print edition artwork beside this page as the social preview.
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", siteName: "inkwrite" },
  twitter: { card: "summary_large_image", title, description },
};

// Loads the inline DM Sans (InlineFonts). document.fonts.load("16px DM Sans") would also fetch the shared
// font files that fonts.css declares under the same names.
const loadFaces = 'var g={};document.fonts.forEach(function(f){if(f.family=="DM Sans")g[f.family]=f});for(var k in g)g[k].load().catch(function(){})';

export default function LandingPage() {
  return (
    <div className={styles.page} id="top" suppressHydrationWarning>
      <InlineFonts />
      {/* Data-URI faces still load asynchronously on first use, a few tasks
          behind, so without this the first frame sets the hero in a fallback
          and then shifts. On a slow connection the async module starts them
          as soon as they are parsed, seconds before the stylesheets arrive. On
          a fast one with a slow processor the module can run late, so the
          classic script (which waits for the stylesheets) starts them before
          the header and hero are even parsed. */}
      <script type="module" async dangerouslySetInnerHTML={{__html:loadFaces}} />
      <script dangerouslySetInnerHTML={{__html:loadFaces}} />
      {/* After the faces have started loading (a classic script waits for the
          stylesheets, so one before InlineFonts would hold the faces back and
          the hero's first frame would be set in a fallback), but before the
          header and hero: the first-frame marks, and a decorative image that
          fails is hidden (pen.ts). */}
      <script dangerouslySetInnerHTML={{__html:firstScript}} />
      <Guard find="#top > header"><Header /></Guard>
      <Guard find=""><Entrances /></Guard>
      <main>
        <Guard find='main > section[aria-labelledby="name"]'><Hero /></Guard>
        {/* A classic inline script waits for the stylesheets and holds the
            parser here until they arrive. So on a slow connection the first
            frame lays out only the header and the hero, not the whole page that
            has streamed in by then; the rest parses straight after. Before that
            first frame it skips the wordmark's dissolve if this session has
            seen it, and from here on keeps every keystroke meant for the
            draft until the editor takes over (pen.ts). */}
        <script dangerouslySetInnerHTML={{__html:penScript}} />
        <section className={moment.moment} data-feature="" id="sketch" suppressHydrationWarning>
          <div className={moment.feature}>
            <h2>draw as you write</h2>
            <p>Type /draw to sketch a flight path, then go straight back to your notes.</p>
            <Guard find="#sketch-player"><Sketch /></Guard>
          </div>
        </section>
        <section className={moment.moment} data-feature="" id="diagram" suppressHydrationWarning>
          <Guard find='[data-ambient="late"]'><Ambient band="late" /></Guard>
          <div className={moment.feature}>
            <h2>bring a model to life</h2>
            <p>Fill the hall and watch the echo fade. Copy the model into any /html block.</p>
            <Guard find="#diagram-player"><Player><RestingPage /></Player></Guard>
          </div>
        </section>
        <section className={moment.moment} data-feature="" id="together" suppressHydrationWarning>
          <Guard find='[data-ambient="pool"]'><Ambient band="pool" /></Guard>
          <div className={moment.feature}>
            <h2>write together</h2>
            <p>Parth is editing the lab notes. Should Ram be able to edit or just leave comments?</p>
            <Guard find="#together-player"><Together /></Guard>
          </div>
        </section>
        <section className={moment.moment} data-feature="" id="rewind" suppressHydrationWarning>
          <div className={moment.feature}>
            <h2>rewind a draft</h2>
            <p>A rewrite lost the measurements. Parth’s 4:31 pm draft still has them.</p>
            <Guard find="#rewind-player"><Rewind /></Guard>
          </div>
        </section>
        <section className={moment.moment} data-feature="" id="ask-ink" suppressHydrationWarning>
          <Guard find='[data-ambient="evening"]'><Ambient band="evening" /></Guard>
          <div className={moment.feature}>
            <h2>ask ink</h2>
            <p>Ink tightened the conclusion. Would you keep “Maybe”?</p>
            <Guard find="#ask-ink-player"><AskInk /></Guard>
          </div>
        </section>
        <Plans />
        <Guard find="#why"><Ending /></Guard>
        <Guard find="#your-turn"><YourTurn /></Guard>
      </main>
      <Guard find="#top > footer"><Footer /></Guard>
    </div>
  );
}
