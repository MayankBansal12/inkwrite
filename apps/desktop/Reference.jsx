import { useEffect, useState } from "react";

import { files, readDocument } from "@/editor/store";
import { plainText } from "@/editor/VersionHistory";
import "./reference.css";

export function Reference() {
  const [docs, setDocs] = useState();
  const [query, setQuery] = useState("");
  const [error, fail] = useState("");
  const [selected, select] = useState();
  useEffect(() => {
    files().then(all => setDocs(all.filter(d => !d.archived).sort((a, b) => b.modified - a.modified)))
      .catch(() => fail("Couldn’t open your documents."));
    const cancel = e => { if (e.key === "Escape") window.referenceChoice(null); };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  const matches = docs?.filter(d => (d.name || d.title).toLowerCase().includes(query.toLowerCase()));
  async function confirm() {
    try {
      const { doc } = await readDocument(selected.id);
      const text = doc && plainText(doc);
      if (!text?.trim()) return fail("This document is empty.");
      if (text.length > 40000) return fail("Choose a shorter document (up to 40,000 characters).");
      window.referenceChoice({ label: selected.name || selected.title, text });
    } catch { fail("Couldn’t read that document."); }
  }
  return <main className="reference-picker" data-theme={window.inkPage.read()?.theme || "Light"}>
    <h1>On this device</h1>
    <p>Only the selected document’s saved text will be copied to your cloud chat and included with messages until you remove it.</p>
    <input type="search" autoFocus aria-label="Search local documents" placeholder="Search documents" value={query}
      onChange={e => { setQuery(e.target.value); select(null); fail(""); }}/>
    <section>
      {!matches?.length && !error && <p>{docs ? "No matching documents" : "Opening documents…"}</p>}
      {matches?.map(doc => <button key={doc.id} aria-pressed={selected === doc} onClick={() => { select(doc); fail(""); }}>
        <span>{doc.name || doc.title}</span>
      </button>)}
    </section>
    {error && <p role="alert">{error}</p>}
    <footer><button onClick={() => window.referenceChoice(null)}>Cancel</button>
      <button disabled={!selected} onClick={confirm}>Use as reference</button></footer>
  </main>;
}
