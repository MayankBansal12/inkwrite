import { SketchIcon } from "sketchicon/server";
import Quill from "@sketchicon/hugeicons/icons/quill-write-01";
import Team from "@sketchicon/hugeicons/icons/user-group-02";
import { Arrow } from "./Wordmark";
import moment from "./moment.module.css";
import styles from "./plans.module.css";

const questions = [
  ["Do I need an account?", "No. You can write in this browser. Sign in to create and share cloud documents."],
  ["Where is my work saved?", "Local drafts stay in this browser. Cloud documents are saved to your account."],
  ["Can I choose who edits a document?", "Yes. Open Share and give people permission to view, comment or edit."],
  ["Does Ink change my writing automatically?", "No. You can accept or reject each suggestion."],
  ["Can I take my writing with me?", "Yes. Choose Download HTML from the inkwrite menu."],
];

export function Plans() {
  const cloud = process.env.NEXT_PUBLIC_CLOUD_ENABLED === "true";
  return <>
    <section id="pricing" className={moment.moment}>
      <h2>pricing</h2>
      <div className={styles.plans}>
        <article>
          <SketchIcon icon={Quill} size={54} aria-hidden/>
          <h3>for individuals</h3>
          <strong>free</strong>
          <ul>
            <li>One workspace with up to 3 team members</li>
            <li>Sketches, equations and live diagrams</li>
            <li>Version history and Ask Ink</li>
          </ul>
          <a className={styles.action} href={cloud ? "/docs" : "#your-turn"}>
            {cloud ? "sign in to share" : "try the editor"} <span><Arrow /></span>
          </a>
        </article>
        <article>
          <SketchIcon icon={Team} size={54} aria-hidden/>
          <h3>for business</h3>
          <strong>let&apos;s talk</strong>
          <p>Writing with a larger team? Tell us how many people and workspaces you need.</p>
          <a className={styles.action} href="mailto:hi@inkwrite.page?subject=inkwrite%20for%20business">
            talk to us <span><Arrow /></span>
          </a>
        </article>
      </div>
    </section>
    <section id="faq" className={moment.moment}>
      <h2>faq</h2>
      <div className={styles.questions}>
        {questions.map(([question, answer]) => <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>)}
      </div>
    </section>
  </>;
}
