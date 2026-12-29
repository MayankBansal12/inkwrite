import type { CSSProperties, ReactNode } from "react";
import { cursorInk, Face } from "@/cloud/Avatar";
import styles from "./scene.module.css";

// The experiment has three writers. Each has one of the product's avatars,
// which also decides the ink of their cursor.
export const people = {
  you: { name: "Rishi", avatar: 4 },
  parth: { name: "Parth", avatar: 2 },
  ram: { name: "Ram", avatar: 3 },
};
export type Person = keyof typeof people;
const ink = (who: Person) => ({ "--who": cursorInk(people[who].avatar) }) as CSSProperties;

export function Portrait({ who, size = 24 }: { who: Person; size?: number }) {
  return <Face {...people[who]} size={size} />;
}

/** Another writer's cursor, with whatever they have selected behind it. */
export function Cursor({ who, children }: { who: Person; children?: ReactNode }) {
  return <span style={ink(who)}>
    {children && <span className={styles.selected}>{children}</span>}
    <span className={styles.caret}><span>{people[who].name}</span></span>
  </span>;
}
