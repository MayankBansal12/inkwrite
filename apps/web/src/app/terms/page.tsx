import styles from "../privacy/info.module.css";

export const metadata = {
  title: "Terms of use · inkwrite",
  description: "What’s included for individuals and when you need an inkwrite account.",
};

export default function Terms() {
  return <main className={styles.page}>
    <article>
      <a href="/">← inkwrite</a>
      <h1>Terms of use</h1>
      <p>inkwrite is free for individuals with one workspace and up to 3 team members. For business use, <a href="mailto:hi@inkwrite.page">contact Phailao Labs Inc</a>.</p>
      <p>Write, sketch, add equations and build interactive diagrams in one document. The writing assistant is included.</p>
      <h2>Without an account</h2>
      <p><a href="/playground">Start writing</a> to open the local editor. You can keep multiple files in this browser, revisit earlier versions and download your work as HTML. Local files don’t sync across devices.</p>
      <h2>Writing together</h2>
      <p>To work across devices or collaborate, create a cloud document. Everyone opening a shared document needs to sign in. Local drafts stay separate.</p>
      <p>Each uploaded image can be up to 5 MB. A cloud document has a limit of 950,000 bytes, including formatting and drawings. Images are stored separately.</p>
      {process.env.NEXT_PUBLIC_CLOUD_ENABLED === "true" && <p><a href="/docs">Open cloud docs →</a></p>}
      <h2>Using the assistant</h2>
      <p>Ask Ink needs a connection to the AI service. Review its suggestions before applying them. You can keep writing if the assistant is unavailable.</p>
      <p>Questions? Email <a href="mailto:hi@inkwrite.page">hi@inkwrite.page</a>.</p>
      <nav aria-label="More about inkwrite">
        <a href="/privacy">Privacy &amp; storage</a>
        <a href="https://github.com/MayankBansal12">Mayank on GitHub ↗</a>
      </nav>
    </article>
  </main>;
}
