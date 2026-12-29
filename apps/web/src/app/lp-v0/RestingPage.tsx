import { drawing } from "./model";
import { title, explanation } from "./recording";
import styles from "./rest.module.css";

// Same illustration before the editor loads, with no second iframe.
export function RestingPage() {
  return <div className={styles.page}>
    <h3>{title}</h3>
    <p>{explanation}</p>
    <div className={styles.model}>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed local SVG from model.ts without user data. */}
      <div dangerouslySetInnerHTML={{__html:drawing.replace('color="#ffb363"', 'color="#47445e"')}}/>
      <div className={styles.meter}><span>Audience<br/>0%</span><i/><span>Echo<br/>2.4 s</span></div>
    </div>
  </div>;
}
