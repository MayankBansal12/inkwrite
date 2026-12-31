import { SketchIcon } from "sketchicon/server";
import Github from "@sketchicon/hugeicons/icons/github";
import Mail from "@sketchicon/hugeicons/icons/mail-01";
import Privacy from "@sketchicon/hugeicons/icons/shield-key";
import Terms from "@sketchicon/hugeicons/icons/legal-document-01";
import { Arrow } from "./Wordmark";
import { Mark, Flight } from "./FooterMark";
import styles from "./footer.module.css";

const links = [
  ["/privacy", "privacy", Privacy],
  ["/terms", "terms", Terms],
  ["https://github.com/MayankBansal12", "GitHub", Github],
  ["mailto:hi@inkwrite.page", "hi@inkwrite.page", Mail],
] as const;

export function Footer(){
  return <footer id="footer" className={styles.footer}>
    <picture className={styles.glass}>
      <source media="(max-width:650px)" srcSet="/textures/footer-glass-phone.webp" />
      <img src="/textures/footer-glass.webp" loading="lazy" alt="" />
    </picture>
    <picture className={styles.coast}>
      <source media="(max-width:650px)" srcSet="/textures/footer-coast-phone.webp" />
      <source media="(max-width:1100px)" srcSet="/textures/footer-coast-tablet.webp" />
      <img src="/textures/footer-coast.webp" loading="lazy" alt="" />
    </picture>
    <Mark/>
    <p>write something you&apos;d want to read again.</p>
    <a className={styles.start} href="/playground?start=blank">
      start writing <span><Arrow/></span>
    </a>
    <Flight/>
    <div className={styles.links}>
      <nav aria-label="Footer">
        {links.map(([url, label, icon]) => <a href={url} key={url}>
          <SketchIcon icon={icon} size={20} aria-hidden/>{label}
        </a>)}
      </nav>
      <small>© 2026 Phailao Labs Inc</small>
    </div>
  </footer>;
}
