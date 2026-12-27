import katex from "katex";
// Only the rules this static maths uses (lp-v0/assets/katex/critical.py), so the
// formula is styled at first paint; the editor brings the full sheet.
import "./katex-rest.css";
import { drawing } from "./model";
import { page } from "./recording";
import styles from "./rest.module.css";

// The same final document supplies both the static HTML and editor handoff.
// Only local, fixed demo content is serialized here.
export function RestingPage() {
  const [title,problem,sketch,question,formula]=page.content;
  const line=(node:object)=>(node as {content:{text:string}[]}).content[0].text;
  const attrs=(node:object)=>(node as {attrs:Record<string,string>}).attrs;
  return <div className={styles.page}>
    <h3>{line(title)}</h3>
    <p>{line(problem)}</p>
    <div className={styles.sketch} dangerouslySetInnerHTML={{__html:attrs(sketch).svg}} />
    <p>{line(question)}</p>
    <div className={styles.formula} dangerouslySetInnerHTML={{__html:katex.renderToString(attrs(formula).latex,{displayMode:true})}}/>
    <div className={styles.model}>
      <div className={styles.lamp} dangerouslySetInnerHTML={{__html:drawing.replaceAll('id="','id="rest-').replace("url(#light)","url(#rest-light)")}}/>
      <div className={styles.meter}>Lamp <i/><span><small>Light on the page</small><strong>1,200</strong> lux</span></div>
    </div>
  </div>;
}
