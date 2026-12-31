import { SketchIcon } from "sketchicon/server";
import Check from "@sketchicon/hugeicons/icons/check";
import Add from "@sketchicon/hugeicons/icons/add-01";
import Quill from "@sketchicon/hugeicons/icons/quill-write-01";
import Team from "@sketchicon/hugeicons/icons/user-group-02";
import { Arrow } from "./Wordmark";
import moment from "./moment.module.css";
import styles from "./plans.module.css";

const questions = [
  ["Can I write without signing up?", "Yes. Choose “start writing” to open the editor. Your work stays in this browser."],
  ["Will my draft be on my other devices?", "Local drafts stay in this browser. Sign in and create a cloud document to write on another device."],
  ["How do I share a draft for feedback?", "Open Share in a cloud document and choose Commenter. Readers can leave notes without changing your text."],
  ["What does Ink see when I ask for help?", <>When you send a message, Ink can receive your selection, nearby text and attachments. You choose which edits to keep. <a href="/privacy">Read about privacy</a>.</>],
  ["Can I keep a copy on my computer?", "Yes. Open the inkwrite menu and choose Download HTML. You can open the file in a browser."],
] as const;

export function Plans() {
  const cloud = process.env.NEXT_PUBLIC_CLOUD_ENABLED === "true";
  return <>
    <section id="pricing" className={moment.moment}>
      <h2>pricing</h2>
      <div className={styles.plans}>
        <article>
          <div className={styles.plan}>
            <span className={styles.seal}><SketchIcon icon={Quill} size={40} aria-hidden/></span>
            <h3>for individuals</h3>
            <strong>free</strong>
          </div>
          <ul>
            <li><SketchIcon icon={Check} size={20} strokeWidth={2}/>One workspace with up to 3 team members</li>
            <li><SketchIcon icon={Check} size={20} strokeWidth={2}/>Drawings, equations and live diagrams</li>
            <li><SketchIcon icon={Check} size={20} strokeWidth={2}/>Version history and Ask Ink</li>
          </ul>
          <a className={styles.action} href={cloud ? "/docs" : "#your-turn"}>
            {cloud ? "sign in to share" : "try the editor"} <span><Arrow /></span>
          </a>
        </article>
        <article>
          <div className={styles.plan}>
            <span className={styles.seal}><SketchIcon icon={Team} size={40} aria-hidden/></span>
            <h3>for larger teams</h3>
            <strong>business</strong>
          </div>
          <p>Need more than three seats or a separate workspace for each team? Tell us how you work and we’ll talk through the options.</p>
          <a className={styles.action} href="mailto:hi@inkwrite.page?subject=inkwrite%20for%20business">
            talk to us <span><Arrow /></span>
          </a>
        </article>
      </div>
    </section>
    <section id="faq" className={moment.moment}>
      <h2>questions</h2>
      <div className={styles.questions}>
        {questions.map(([question, answer]) => <details key={question}>
          <summary>{question}<SketchIcon icon={Add} size={30} strokeWidth={1.8}/></summary>
          <p>{answer}</p>
        </details>)}
      </div>
    </section>
  </>;
}
