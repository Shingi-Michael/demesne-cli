// Real Electron transcript with a rejected Foundry edit, a successful retry,
// and a second artifact that still needs attention.
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { _electron as electron } from "playwright";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

let round = 0;
let saved = "";
const f = await fixture({
  providerId: "test", modelId: "fixture", contextCapacity: 262144, maxOutputTokens: 1024,
  async listModels() { return [{id:"fixture", provider:"test"}]; },
  async *stream(messages) {
    round++;
    if (round === 2) {
      const result = messages.findLast(message => message.role === "tool");
      saved = JSON.parse(String(result?.content)).id;
    }
    const patch = (find: string) => ({id:saved,base_version:1,edits:[{find,replace:"Revised heading"}],note:"Revise the heading"});
    const calls = [
      ["foundry_save",{title:"Toolbar draft",kind:"doc",description:"A toolbar brief",source:"# Original heading"}],
      ["foundry_edit",patch("No such heading")],
      ["foundry_edit",patch("Original heading")],
      ["foundry_save",{title:"Another page",kind:"doc",source:""}],
    ] as const;
    const call = calls[round-1];
    if (call) yield {type:"tool_call_delta",index:0,idDelta:"call-"+round,nameDelta:call[0],argumentsDelta:JSON.stringify(call[1])};
    else yield {type:"text_delta",delta:"The heading was revised. The other save failed."};
    yield {type:"finish",reason:call ? "tool_calls" : "stop"};
  },
});
let desktop;
try {
  const {session} = await f.client.createSession({workspacePath:f.workspace,trustWorkspace:true});
  await f.client.submitTurn(session.id,{content:"Revise the heading",permissionMode:"deny"});
  const deadline = Date.now()+10000;
  while ((await f.client.getSessionState(session.id)).session.turns.at(-1)?.status!=="completed") {
    if (Date.now()>deadline) throw Error("Fixture did not finish");
    await Bun.sleep(50);
  }
  desktop = await electron.launch({args:[resolve("apps/desktop/build/app"),"--user-data-dir="+join(f.root,"electron"),"--server="+f.server.url,"--workspace="+f.workspace,"--session="+session.id],env:{...f.env,DEMESNE_GLASS:"0"}});
  const page = await desktop.firstWindow();
  const rows = page.locator("#conversation .edit-retries");
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  const repaired = rows.filter({has:page.locator("summary",{hasText:"Updated"})});
  assert.equal(await repaired.locator("summary .k-warning").count(),0);
  assert.equal(await rows.locator("summary .k-warning").count(),1);
  await repaired.locator("summary").focus();
  await page.keyboard.press("Enter");
  await repaired.locator(".retry-diff ins").waitFor();
  assert.equal(await repaired.locator(".retry-diff del").textContent(),"Original heading");
  assert.equal(await repaired.locator(".retry-diff ins").textContent(),"Revised heading");
  assert.match(await repaired.locator(".retry-note").allTextContents().then(words=>words.join(" ")),/no_match/i);
  assert.equal(await repaired.locator(".k-warning").count(),0);
  await page.keyboard.press("Enter");
  assert.equal(await repaired.getAttribute("open"),null);
  console.log("Electron: recovered edit, before/after, failure history, keyboard disclosure and one unresolved warning verified.");
} finally { await desktop?.close(); await f.close(); }
