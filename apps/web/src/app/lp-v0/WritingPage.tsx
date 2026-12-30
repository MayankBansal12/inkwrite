import { useLayoutEffect, useRef } from "react";
import type { Editor as Instance, JSONContent } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { Editor } from "@/editor/Editor";
import { EmbedPreview } from "@/editor/blocks/html";
import { model, playback } from "./model";
import { slashFirst } from "./draft";

const preview = (html: string) => html === model ? html + playback : html;
const start = { head: 1, scroll: 0 };
const noop = () => {};

export default function WritingPage({ doc, focus = false, ready, interactive = true, save }: {
  focus?:boolean; save:(doc:JSONContent)=>void;
  doc: JSONContent; interactive?:boolean; ready:()=>void;
}) {
  const instance = useRef<Instance | null>(null);
  useLayoutEffect(() => {
    let pending = 0;
    function connect() {
      const editor = instance.current;
      if (!editor || editor.isDestroyed) {
        pending = requestAnimationFrame(connect);
        return;
      }
      if (focus) {
        const selection = TextSelection.atEnd(editor.state.doc);
        editor.view.dispatch(editor.state.tr.setSelection(selection));
        editor.view.focus();
      }
      ready();
    }
    connect();
    return () => cancelAnimationFrame(pending);
  }, [focus, ready]);

  return (
    <div className="app" inert={!interactive}>
      <EmbedPreview.Provider value={preview}>
        <Editor instance={instance} initial={doc} onChange={save} resumeAt={start} active
          pinned={false} focus={false} outline={false} closeOutline={noop}
          search={false} closeSearch={noop} find={noop} showSample={noop} slashFirst={slashFirst} />
      </EmbedPreview.Provider>
    </div>
  );
}
