import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

let server, browser, url;
before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  url = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function phone(t) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  t.after(async () => {
    await ctx.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(url);
  await page.locator(".first-run .local").tap();
  await page.locator(".open-card").first().waitFor();
  return page;
}

test("local drafts survive a reload and remain searchable", async t => {
  const p = await phone(t);
  assert.equal(await p.locator(".sky a").getAttribute("href"), "/docs");
  assert.equal(await p.locator(".examples button").count(), 3);
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.locator(".ProseMirror").pressSequentially("Sunlit hills");
  await p.getByText("Saved on device", { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => window.inkBack()), true);
  await p.getByLabel("Search documents").fill("sunlit");
  await p.getByLabel("Open Sunlit hills").waitFor();
  await p.reload();
  await p.getByLabel("Open Sunlit hills").tap();
  assert.equal(await p.locator(".ProseMirror").textContent(), "Sunlit hills");
  await p.setViewportSize({ width: 320, height: 395 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test("a long draft keeps its reading position through cold starts and library visits", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  const prose = p.locator(".ProseMirror:visible");
  await prose.evaluate(el => {
    el.focus();
    document.execCommand("insertText", false, Array.from({ length: 90 }, (_, i) => "The valley in spring, chapter " + (i+1)).join("\n"));
  });
  await p.getByText("Saved on device", { exact: true }).waitFor();
  const pane = p.locator(".write-pane");
  await pane.evaluate(el => el.scrollTop = 1350);
  await p.reload();
  await p.locator(".open-card").first().waitFor();
  // The user might leave the app again before opening the last document.
  await p.reload();
  const check = async expected => {
    await p.locator(".open-card").first().tap();
    await prose.waitFor();
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await pane.evaluate(el => el.scrollTop), expected);
    assert.equal(await prose.evaluate(el => el.contains(document.activeElement)), false);
  };
  await check(1350);
  await pane.evaluate(el => el.scrollTop = 1111);
  await p.evaluate(() => window.inkBack());
  await check(1111);
});

test("draw directly on a page and reopen the sketch", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.locator('.pencil [aria-label="Insert drawing"]').tap();
  const canvas = p.locator(".drawing-host canvas.excalidraw__canvas.interactive").first();
  await canvas.waitFor();
  await p.locator(".drawing-editor.expanded").waitFor();
  const undo = p.locator('.sketch-head [title="Undo drawing"]');
  const redo = p.locator('.sketch-head [title="Redo drawing"]');
  assert.ok(await undo.isDisabled());
  assert.ok(await redo.isDisabled());
  const { x, y } = await canvas.boundingBox();
  await p.mouse.move(x + 40, y + 100);
  await p.mouse.down();
  await p.mouse.move(x + 130, y + 140, { steps: 15 });
  await p.mouse.up();
  await undo.tap();
  await redo.tap();
  await p.getByTitle("Shapes").tap();
  await p.locator(".shape-options").waitFor();
  await p.evaluate(()=>window.inkBack());
  await p.locator(".shape-options").waitFor({state:"hidden"});
  await p.locator(".return-write").tap();
  await p.locator(".drawing-node img").waitFor();
  await p.getByText("Saved on device", { exact: true }).waitFor();
  await p.reload();
  await p.locator(".open-card").first().tap();
  await p.locator(".drawing-node img").waitFor();
  await p.getByTitle("Edit drawing").tap();
  await p.locator(".drawing-editor.expanded .drawing-paper").waitFor();
});

test("review and accept an assistant draft using touch", async t => {
  const p = await phone(t);
  await p.route("**/api/chat", route => route.fulfill({ json: { kind: "draft", text: "Hello hills." } }));
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.getByLabel("Ask Ink").tap();
  await p.getByLabel("Message", { exact: true }).fill("Write one line about hills.");
  await p.getByTitle("Send message").tap();
  await p.getByRole("button", { name: "Accept", exact: true }).tap();
  assert.equal(await p.locator(".ProseMirror").textContent(), "Hello hills.");
});

test("a locked preview offers sign-in without losing the prompt", async t => {
  const p = await phone(t);
  await p.route("**/api/chat", route => route.fulfill({ status: 401, body: "" }));
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.getByLabel("Ask Ink").tap();
  const field = p.getByLabel("Message", { exact: true });
  await field.fill("Write about a lighthouse.");
  await p.getByTitle("Send message").tap();
  await p.locator('[role=alert] a[href="/docs"]').waitFor();
  assert.equal(await field.inputValue(), "Write about a lighthouse.");
  assert.equal(await p.evaluate(() => window.inkBack()), true);
  await p.locator(".desk-chat").waitFor({ state: "hidden" });
});

test("touch block picker, nested Back and checklist formatting", async t => {
  const p = await phone(t);
  const back = () => p.evaluate(() => window.inkBack());
  await p.locator(".shelf-new").tap();
  const text = p.locator(".ProseMirror:visible");
  await text.waitFor();
  await p.getByLabel("Insert block").tap();
  assert.equal(await p.locator(".block-sheet section>div button").count(),15);
  assert.equal(await back(),true);
  await p.locator(".block-sheet").waitFor({state:"hidden"});
  await text.pressSequentially("Checklist");
  await p.locator('.pencil [aria-label="Checklist"]').tap();
  await p.locator('.pencil [aria-label="Checklist"][aria-pressed=true]').waitFor();
  await p.locator('.pencil [aria-label="Undo"]').tap();
  await p.locator('.pencil [aria-label="Checklist"][aria-pressed=false]').waitFor();
  await p.getByLabel("Insert block").tap();
  await p.getByRole("button",{name:"Table",exact:true}).tap();
  await text.locator("table").waitFor();
  assert.match(await text.innerText(), /Checklist/);
});

test("using the drawing shortcut on selected prose preserves the passage", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  const prose = p.locator(".ProseMirror:visible");
  await prose.waitFor();
  await prose.pressSequentially("Keep these words");
  await prose.press("Control+a");
  await p.locator('.pencil [aria-label="Insert drawing"]').tap();
  await p.locator(".drawing-editor").waitFor();
  assert.match(await prose.innerText(), /Keep these words/);
});

test("Back dismisses the open folder, library filters and document controls one at a time", async t => {
  const p = await phone(t);
  const back = () => p.evaluate(() => window.inkBack());
  await p.getByRole("button",{name:"Starred",exact:true}).tap();
  assert.equal(await back(),true);
  await p.locator('.shelf-options button:first-child[aria-pressed=true]').waitFor();
  await p.getByLabel("Folders").tap();
  await p.locator('[role="menu"]').waitFor();
  assert.equal(await back(),true);
  await p.locator('[role="menu"]').waitFor({state:"hidden"});
  assert.equal(await back(),false);
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.locator(".pin-format").tap();
  await p.locator(".format-dock .bubble").waitFor();
  assert.equal(await back(),true);
  await p.locator(".format-dock .bubble").waitFor({state:"hidden"});
  await p.locator(".wordmark").tap();
  await p.getByRole("menuitem",{name:"Find and replace"}).tap();
  await p.locator('[role="menu"]').waitFor({state:"hidden"});
  await p.locator(".find").waitFor();
  await p.locator(".ProseMirror").tap();
  assert.equal(await back(),true);
  await p.locator(".find").waitFor({state:"hidden"});
  await p.locator(".ProseMirror:visible").waitFor();
});

test("cancelling an empty drawing restores an intact sentence", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  const prose = p.locator(".ProseMirror:visible");
  await prose.pressSequentially("Keep these words together.");
  await prose.press("Home");
  for(let i=0;i<9;i++) await prose.press("Shift+ArrowRight");
  await p.locator('.pencil [aria-label="Insert drawing"]').tap();
  await p.locator(".drawing-editor").waitFor();
  await p.locator(".return-write").tap();
  await p.locator(".drawing-editor").waitFor({state:"hidden"});
  assert.deepEqual(await prose.locator("p").allTextContents(), ["Keep these words together."]);
  await p.getByText("Saved on device", { exact:true }).waitFor();
  await p.reload();
  await p.locator(".open-card").first().tap();
  await prose.waitFor();
  assert.deepEqual(await prose.locator("p").allTextContents(), ["Keep these words together."]);
});

test("Back during a request keeps the response and the writing surface", async t => {
  const p = await phone(t);
  let reply;
  const gate = new Promise(resolve => { reply=resolve; });
  await p.route("**/api/chat", async route => {
    await gate;
    await route.fulfill({json:{kind:"answer",text:"A lighthouse."}});
  });
  await p.locator(".shelf-new").tap();
  await p.getByLabel("Ask Ink").tap();
  await p.getByLabel("Message", {exact:true}).fill("Name something beside the sea.");
  await p.getByTitle("Send message").tap();
  await p.getByTitle("Stop response").waitFor();
  await p.evaluate(() => window.inkBack());
  await p.locator(".pencil").waitFor();
  await p.locator(".ProseMirror").pressSequentially("High tide.");
  reply();
  await p.getByLabel("Ask Ink").tap();
  await p.getByText("A lighthouse.", {exact:true}).waitFor();
  assert.equal(await p.locator(".ProseMirror").textContent(),"High tide.");
});

for (const [block,field,value] of [["Math","LaTeX source","x^2=4"],["HTML","HTML source","<b>Harbor</b>"]]) {
  test(block + " opens locally, flushes on Back and stays closed on reload", async t => {
    const p = await phone(t);
    await p.locator(".shelf-new").tap();
    await p.getByLabel("Insert block").tap();
    await p.getByRole("button",{name:block,exact:true}).tap();
    await p.getByLabel(field).fill(value);
    assert.equal(await p.evaluate(() => window.inkBack()),true);
    await p.getByText("Saved on device",{exact:true}).waitFor();
    await p.reload();
    await p.locator(".open-card").first().tap();
    await p.locator(block==="Math"?".math-node":".html-node").waitFor();
    assert.equal(await p.getByLabel(field).count(),0);
  });
}

test("the display math typing shortcut opens the field for its author", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").pressSequentially("$$ ");
  await p.getByLabel("LaTeX source").fill("x^2");
  await p.getByRole("button",{name:"Done",exact:true}).tap();
  await p.locator(".math-editor").waitFor({state:"hidden"});
  await p.locator(".math-render .katex").waitFor();
});

test("selection actions fit above the typing row and preserve the range", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  const prose = p.locator(".ProseMirror:visible");
  await prose.pressSequentially("Words beside the sea");
  await prose.press("Control+a");
  await p.locator(".ask-selection").waitFor();
  for(const width of [320,360,412]) {
    await p.setViewportSize({width,height:465});
    await p.waitForFunction(() => {
      const bar = document.querySelector(".bubble")?.getBoundingClientRect();
      return bar && Math.abs(bar.bottom-document.querySelector(".pencil").getBoundingClientRect().top)<2;
    });
    const boxes=await p.locator(".bubble button:visible").evaluateAll(buttons =>
      buttons.map(button => button.getBoundingClientRect().toJSON()));
    assert.equal(boxes.length,7);
    assert.ok(boxes.every(b => b.width>=42 && b.height>=42 && b.right<=width && b.y===boxes[0].y));
  }
  await p.locator('.pencil [aria-label="Bold"]').tap();
  assert.equal(await prose.locator("strong").innerText(),"Words beside the sea");
});

test("touch rename, cancel, move and grid preference survive navigation", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:visible").pressSequentially("First paragraph");
  await p.getByLabel("Rename document",{exact:true}).click();
  await p.getByLabel("Document name",{exact:true}).fill("River walk");
  await p.getByRole("button",{name:"Save",exact:true}).tap();
  await p.locator("button.doc-name",{hasText:"River walk"}).waitFor();
  await p.getByLabel("All documents").tap();
  await p.getByLabel("Options for River walk").tap();
  await p.getByRole("menuitem",{name:"Rename",exact:true}).tap();
  await p.getByLabel("Document name",{exact:true}).fill("Not this name");
  await p.getByRole("button",{name:"Cancel",exact:true}).tap();
  await p.getByLabel("Options for River walk").tap();
  await p.getByRole("menuitem",{name:"Move to folder"}).tap();
  await p.getByLabel("Folder name").fill("Weekends");
  await p.getByRole("button",{name:"Save",exact:true}).tap();
  await p.locator(".folder-row button",{hasText:"Weekends"}).tap();
  await p.getByTitle("Grid view").tap();
  await p.reload();
  await p.getByTitle("List view").waitFor();
  await p.locator(".folder-row button",{hasText:"Weekends"}).tap();
  await p.getByLabel("Open River walk").tap();
  await p.locator(".ProseMirror:visible").waitFor();
});

test("a link can be applied to the selected words without a hardware keyboard", async t => {
  const p = await phone(t);
  await p.locator(".shelf-new").tap();
  const prose = p.locator(".ProseMirror:visible");
  await prose.pressSequentially("Read more");
  await prose.press("Control+a");
  await p.locator('.bubble [aria-label="Link"]').tap();
  await p.getByLabel("Link address").fill("example.com");
  await p.getByRole("button",{name:"Apply",exact:true}).tap();
  assert.equal(await prose.locator("a").getAttribute("href"), "https://example.com");
});

test("existing pages open for reading, new pages focus the keyboard", async t => {
  const p = await phone(t);
  await p.getByRole("button",{name:"Templates",exact:true}).tap();
  await p.getByRole("button",{name:"Research",exact:true}).tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.waitForTimeout(300);
  assert.equal(await p.locator(".ProseMirror:focus").count(),0);
  assert.equal(await p.locator(".write-pane").evaluate(el=>el.scrollTop),0);
  await p.getByLabel("All documents").tap();
  await p.locator(".shelf-new").tap();
  await p.locator(".ProseMirror:focus").waitFor();
});

test("a stale selection does not prevent a fresh question after an edit", async t => {
  const p = await phone(t);
  await p.route("**/api/chat", r=>r.fulfill({json:{kind:"answer",text:"It is low tide."}}));
  await p.locator(".shelf-new").tap();
  const prose=p.locator(".ProseMirror:visible");
  await prose.pressSequentially("A quiet beach");
  await prose.press("Control+a");
  await p.locator(".ask-selection").tap();
  await p.locator(".attached-paper").waitFor();
  await p.evaluate(()=>window.inkBack());
  await p.locator(".desk-chat").waitFor({state:"hidden"});
  await prose.press("End");
  await prose.pressSequentially(" after dark");
  await p.getByLabel("Ask Ink").tap();
  await p.getByLabel("Message",{exact:true}).fill("When can we see starfish?");
  await p.getByTitle("Send message").tap();
  await p.getByRole("button",{name:"Just my message"}).tap();
  await p.getByText("It is low tide.",{exact:true}).waitFor();
});

for (const skipDocument of [false, true]) {
  test("an unsent prompt can drop an outdated passage without sharing the page" +
    (skipDocument ? " after choosing message-only" : ""), async t => {
    const p = await phone(t);
    const requests = [];
    await p.route("**/api/chat", r => {
      requests.push(r.request().postDataJSON());
      return r.fulfill({json:{kind:"answer",text:"Understood."}});
    });
    await p.locator(".shelf-new").tap();
    const prose = p.locator(".ProseMirror:visible");
    const message = p.getByLabel("Message",{exact:true});
    const send = p.getByTitle("Send message");
    const back = async () => {
      await p.evaluate(()=>window.inkBack());
      await p.locator(".desk-chat").waitFor({state:"hidden"});
    };
    await prose.pressSequentially("A private passage");
    if (skipDocument) {
      await p.getByLabel("Ask Ink").tap();
      await message.fill("Just checking");
      await send.tap();
      await p.getByRole("button",{name:"Just my message"}).tap();
      await p.getByText("Understood.",{exact:true}).waitFor();
      await back();
      requests.length = 0;
    }
    await prose.press("Control+a");
    await p.locator(".ask-selection").tap();
    await p.locator(".attached-paper").waitFor();
    await message.fill("Half typed");
    await back();
    await prose.press("End");
    await prose.pressSequentially(" changed");
    await p.getByLabel("Ask Ink").tap();
    await p.locator(".attached-paper").waitFor();
    assert.equal(await message.inputValue(),"Half typed");
    await message.fill("A new question");
    await send.tap();
    const omit = p.getByRole("button",{name:"Send without it"});
    await omit.waitFor();
    assert.equal(requests.length,0);
    await omit.tap();
    if (!skipDocument) {
      await p.getByRole("button",{name:"Include document"}).waitFor();
      assert.equal(requests.length,0);
      await p.getByRole("button",{name:"Just my message"}).tap();
    }
    await p.getByText("Understood.",{exact:true}).nth(skipDocument ? 1 : 0).waitFor();
    assert.equal(requests.length,1);
    assert.equal(requests[0].userPrompt,"A new question");
    assert.deepEqual(requests[0].editable,[]);
    assert.deepEqual(requests[0].targets,[]);
    assert.ok(!JSON.stringify(requests[0]).includes("private passage"));
  });
}

test("first run has a stable action, Back, Skip, sign-in and an offline exit", async t => {
  const p = await browser.newPage({viewport:{width:320,height:620},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  t.after(()=>p.close());
  await p.goto(url);
  const next = p.locator(".first-run footer :first-child").first();
  const bounds = await next.boundingBox();
  await next.tap();
  await p.getByRole("heading",{name:"Meet Ink."}).waitFor();
  assert.deepEqual(await next.boundingBox(),bounds);
  assert.equal(await p.evaluate(()=>window.inkBack()),true);
  await p.getByText("Get started",{exact:false}).waitFor();
  await p.getByRole("button",{name:"Skip"}).tap();
  assert.equal(await p.getByRole("link",{name:"Sign in to Inkwrite"}).getAttribute("href"),"/docs");
  assert.deepEqual(await next.boundingBox(),bounds);
  await p.locator(".local").tap();
  await p.locator(".shelf-new").waitFor();
  await p.reload();
  await p.locator(".shelf-new").waitFor();
  assert.equal(await p.locator(".first-run").count(),0);
});

test("Back preserves Starred, search and scroll, and Cancel restores the library", async t => {
  const p=await phone(t);
  for (let i=0; i<4; i++) {
    await p.locator(".shelf-new").tap();
    await p.locator(".ProseMirror:visible").pressSequentially("Evening "+i);
    await p.getByLabel("All documents").tap();
    await p.getByLabel("Options for Evening "+i).tap();
    await p.getByRole("menuitem",{name:"Star",exact:true}).tap();
    await p.locator(".file-caption strong svg").nth(i).waitFor();
  }
  await p.setViewportSize({width:740,height:360});
  await p.locator(".sky a").waitFor();
  await p.getByRole("button",{name:"Starred",exact:true}).tap();
  await p.getByLabel("Search documents").fill("evening");
  await p.setViewportSize({width:320,height:321});
  const first=p.locator(".open-card").first();
  await first.waitFor();
  const box=await first.boundingBox();
  assert.ok(box.y+box.height<=321);
  const shelf=p.locator(".shelf");
  await shelf.evaluate(el=>el.scrollTop=90);
  await p.locator(".open-card").nth(1).tap();
  await p.locator(".ProseMirror:visible").waitFor();
  await p.getByLabel("All documents").tap();
  await p.locator(".match-line").first().waitFor();
  await p.waitForFunction(()=>document.querySelector(".shelf").scrollTop===90);
  assert.equal(await p.getByLabel("Search documents").inputValue(),"evening");
  assert.equal(await p.getByRole("button",{name:"Starred",exact:true}).getAttribute("aria-pressed"),"true");
  await p.evaluate(()=>window.inkBack());
  await p.locator(".sky a").waitFor();
});

test("writing chrome stays still across a save and keyboard resize",async t=>{
  const p=await phone(t);
  await p.locator(".shelf-new").tap();
  const body=p.locator(".ProseMirror:visible");
  await body.waitFor();
  const geometry=()=>p.evaluate(()=>[".doc-name",".pin-format",".pencil button:last-of-type",".editor"].map(sel=>{
    const {x,y,width}=document.querySelector(sel).getBoundingClientRect();
    return [x,sel.startsWith(".pencil")?innerHeight-y:y,width];
  }));
  // The entry transition deliberately moves the whole page horizontally.
  await p.locator(".desk-main").evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  const initial=await geometry();
  await body.pressSequentially("A gentle afternoon by the river");
  await p.setViewportSize({width:360,height:430});
  await p.getByText("Saved on device",{exact:true}).waitFor();
  assert.deepEqual(await geometry(),initial);
});
