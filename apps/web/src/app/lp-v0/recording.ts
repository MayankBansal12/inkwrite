import type { JSONContent } from "@tiptap/react";
import desk from "./desk-scene.json";
import { model } from "./model";

// The lamp card plays one edit, once, and then holds its last frame.
export const editLength = 3150;
const text = (value:string) => ({type:"text", text:value});
const paragraph = (value="") => ({type:"paragraph",content:value?[text(value)]:[]});

export const page = {type:"doc",content:[
  {...paragraph("My desk"),type:"heading",attrs:{level:3}},
  paragraph("The lamp sits behind the laptop. I give up after a line or two."),
  {type:"drawing",attrs:desk},
  paragraph("How much light reaches the page?"),
  {type:"mathBlock",attrs:{latex:"E = \\frac{I \\cos\\theta}{d^2}"}},
  {type:"htmlBlock",attrs:{html:model}},
  paragraph(),
]} satisfies JSONContent;
