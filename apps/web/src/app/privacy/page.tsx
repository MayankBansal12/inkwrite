import styles from "./info.module.css";

export const metadata = {
  title: "Privacy & storage · inkwrite",
  description: "Where inkwrite saves documents and what leaves your browser when you share or use Ask Ink.",
};

export default function Privacy() {
  return <main className={styles.page}>
    <article>
      <a href="/">← inkwrite</a>
      <h1>Privacy &amp; storage</h1>
      <h2>Writing on this device</h2>
      <p>The draft on the home page and files in the <a href="/playground">local editor</a> are saved in this browser. Signing in doesn’t upload them. Anyone with access to your browser profile can open them.</p>
      <p>Clearing site data removes local writing. To keep a copy, open your draft in the editor and choose <strong>Download HTML</strong> from the inkwrite menu.</p>
      <h2>Cloud documents</h2>
      <p>WorkOS handles sign-in. inkwrite stores cloud documents, uploaded images and version history in Convex. Sharing a link can let other signed-in people read, comment or edit, depending on the access you choose.</p>
      <p>Editors can see past versions, including deleted passages. Check the history before granting edit access.</p>
      <h2>Ask Ink</h2>
      <p>Opening the assistant leaves your draft in place. When you send a message, even in a local document, inkwrite sends your request through its server to DeepSeek V4.1 Flash via OpenCode Go.</p>
      <p>This can include text around your cursor, selected or attached writing, image and drawing previews, writing preferences and recent conversation history. Chat history is saved in this browser.</p>
      <p>Only send material you’re comfortable sharing with those services. inkwrite can’t guarantee how long they keep requests or whether they use them for training.</p>
      {process.env.VERCEL && <>
        <h2>Site analytics</h2>
        <p>This site uses Vercel Web Analytics to measure visits.</p>
      </>}
      <p>Questions? Email <a href="mailto:hi@inkwrite.page">hi@inkwrite.page</a>.</p>
      <nav aria-label="More about inkwrite">
        <a href="/terms">Terms of use</a>
        <a href="https://github.com/MayankBansal12">Mayank on GitHub ↗</a>
      </nav>
    </article>
  </main>;
}
