import type { JSONContent } from "@tiptap/react";
import { model } from "./model";

export const editLength = 3150;
export const title = "Why does a full hall sound different?";
export const explanation = "People absorb sound. In this model, a full house cuts the echo time in half.";
const text = (value:string) => ({type:"text", text:value});

export const page = {type:"doc",content:[
  {type:"heading",attrs:{level:3},content:[text(title)]},
  {type:"paragraph",content:[text(explanation)]},
  {type:"htmlBlock",attrs:{html:model}},
  {type:"paragraph"},
]} satisfies JSONContent;
