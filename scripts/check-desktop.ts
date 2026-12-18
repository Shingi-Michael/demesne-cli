/** Real Electron smoke test with disposable daemon, workspace, and credentials. */
import { _electron as electron, type ElectronApplication, type Page } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import sharp from "sharp";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

const packagedExecutable = process.argv[2];
const application = resolve("apps/desktop/build/app");
assert(existsSync(join(application, "main.cjs")), "Run bun scripts/prepare-desktop.ts first");
const output = resolve("test-results/desktop");
mkdirSync(output, { recursive: true });
const prompt = "Desktop smoke: update hello.ts and run its check";
const followUp = "Desktop smoke: continue while the window is closed";
const aside = "Desktop smoke: a second conversation";
const asideDone = "A second conversation is here.";
// A wide table: alignment, number columns and sideways scroll (pass 119 A).
const smokeTable = ["| Model | Provider | Turns | Finished | Tool calls | Tool errors | Checks passed | Tok/s | First token | Drive runs | Notes |", "| --- | :---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  "| GPT-6.1 Sol | ChatGPT | 281 | 96% | 3,412 | 41 | 88% | 58 | 0.8 s | 7 | Most of the month's work |", "| Qwen 3.8 27B | LM Studio on this Mac | 118 | 90% | 1,206 | 33 | 79% | 34 | 0.3 s | 2 | Fastest to start |",
  "| `desktop-small` | Local | 9 | 100% | 22 | 0 | 100% | 120 | 0.1 s | 0 | — |"].join("\n");
let asideAnswers = 0;
// A sub-agent's turn: the chat asks an agent, the agent reads one file and
// reasons (which must stay with it), then the chat answers.
const agentPrompt = "Desktop smoke: ask an agent where the greeting lives", agentTask = "Find the greeting", agentAsk = "Where is the greeting defined?";
const agentDone = "The agent found it.", agentFound = "hello.ts holds the greeting.", agentThought = "A private thought the window must never show.";
const completed = "Verified the desktop change.";
const afterClose = "Daemon work completed after the window closed.";
const thinkingPrompt = "Desktop smoke: readable thinking";
const previewPrompt = "Desktop smoke: run the site";
const overlapPrompt = "Desktop smoke: edit what another agent changed";
const askPrompt = "Desktop smoke: ask me first";
const missionPushPrompt = "Desktop smoke: the mission tries to push";
const brokePrompt = "Desktop smoke: break a check";
const steerPrompt = "Desktop smoke: steer me";
const habitPrompt = "Desktop smoke: check the version again";
const steerWords = "not lexer, the bug is in parser.ts";
let releaseSteer!: () => void;
const steerGate = new Promise<void>(resolve => { releaseSteer = resolve; });
let releaseAsk!: () => void;
const askGate = new Promise<void>(resolve => { releaseAsk = resolve; });
const stretchPrompt = "Desktop smoke: a stretch of steps";
let releaseStretch!: () => void, stretchRound = 0;
const stretchGate = new Promise<void>(resolve => { releaseStretch = resolve; });
let overlapRound = 0;
// Threads (pass 232): the chat starts three threads, each on its own job.
// One is held until the window has shown it working, one asks a question
// first, one comes straight back.
const threadsPrompt = "Desktop smoke: split this into threads";
const threadNotePrompt = "Desktop smoke: tell the greeting thread to be warmer";
let threadNoteRound = 0;
// The greeting thread waits in a command (not in a model call, which would
// hold the one inference slot the orchestrator needs to answer) until the
// check releases it.
let threadsRound = 0;
// Threads proposed first: two more jobs that wait for Start. The credits
// thread's first try stops, so its line offers Try again.
const proposePrompt = "Desktop smoke: propose two threads";
let proposeRound = 0, creditsTries = 0;
const threadGateFile = join(tmpdir(), `demesne-thread-gate-${process.pid}`);
const releaseThread = () => writeFileSync(threadGateFile, "go");
// A stand-in Heartbeat daemon: Claude Code works in this project on this
// machine, Codex in the second project on a paired one.
const heartbeatSocket = join(mkdtempSync(join(tmpdir(), "hb-")), "control.sock");
const heartbeatDaemon = Bun.listen({ unix: heartbeatSocket, socket: { data(socket, chunk) {
  const request = JSON.parse(Buffer.from(chunk).toString("utf8").split("\n")[0]!) as { command?: string; as?: string };
  const reply = (body: Record<string, unknown>) => { socket.write(`${JSON.stringify(body)}\n`); socket.end(); };
  if (request.command === "status") return reply({ status: "ok", node_id: "desktop-node", active_links: [] });
  if (request.command === "agents") return reply({ status: "ok", node_id: "desktop-node", agents: [
    { agent_id: "claude@desktop-node/workspace-k3x7a", node: "desktop-node", transport: "hooks" },
    { agent_id: "codex@macbook-air/sidebar-project-q2m7c", node: "macbook-air", transport: "link" },
  ] });
  if (request.command === "read") return reply({ status: "ok", address: request.as, messages: [] });
  if (request.command === "listen") { socket.write(`${JSON.stringify({ status: "ok", agent_id: request.as })}\n`); return; }
  reply({ status: "error", error: "unknown_command" });
} } });
// A stand-in gh for the pull request on a row: `gh pr view` prints what the
// check last wrote; everything else fails, as if gh had no GitHub here.
const ghBin = mkdtempSync(join(tmpdir(), "gh-")), ghPr = join(ghBin, "pr.json");
writeFileSync(join(ghBin, "gh"), `#!/bin/sh\nif [ "$1" = pr ] && [ "$2" = view ]; then cat "${ghPr}"; exit 0; fi\nexit 1\n`, { mode: 0o755 });
process.env.PATH = `${ghBin}:${process.env.PATH}`;
const ghPullRequest = (state: "OPEN" | "MERGED") => writeFileSync(ghPr, JSON.stringify({
  number: 287, title: "Peek the folded sidebar", url: "https://github.com/demesne/fieldnote/pull/287", state, isDraft: false,
  createdAt: new Date(Date.now() - 3_600_000).toISOString(), mergedAt: state === "MERGED" ? new Date(Date.now() - 60_000).toISOString() : null, closedAt: null,
  reviews: [{ author: { login: "mike" }, state: "COMMENTED", body: "The peek opens too soon.", submittedAt: new Date(Date.now() - 600_000).toISOString() }],
  comments: [], statusCheckRollup: [{ __typename: "CheckRun", name: "build", status: "COMPLETED", conclusion: "SUCCESS", completedAt: new Date(Date.now() - 3_000_000).toISOString() }],
}));
let previewRound = 0;
let askRound = 0, missionRound = 0;
let brokeRound = 0;
// The processor itself, so the last check can let it switch models (turns
// before it run on one fixed model).
let smokeProcessor: { modelId: string; contextCapacity?: number; setModel?: (id: string) => void } | undefined;
const thinkingText = "First reasoning paragraph.\nSecond line stays readable.\n\n" + "A detailed thought with enough words to wrap across several lines. ".repeat(12) + "\n" + "long_identifier_".repeat(90);
let nextThought!: () => void, finishThought!: () => void;
const thoughtGate = new Promise<void>(resolve => { nextThought = resolve; });
const thoughtFinish = new Promise<void>(resolve => { finishThought = resolve; });
let round = 0, release: (() => void) | undefined;
let failSuggestions = false, offerIdeas = false;
// The plan's usage windows the stand-in provider reports.
let smokeLimits: import("../packages/protocol/src/index.ts").PlanLimits[] = [];
const gate = new Promise<void>(done => { release = done; });
const f = await fixture({
  providerId: "test", modelId: "desktop-test", contextCapacity: 262144, maxOutputTokens: 1024,
  planLimits: () => smokeLimits,
  async listModels() { smokeProcessor = this; return [{ id: "desktop-test", provider: "test", contextWindow: 262144, reasoningLevels: ["low", "medium", "high", "xhigh", "max", "ultra"], defaultReasoningLevel: "low" }, { id: "desktop-small", provider: "test", contextWindow: 32768 }, { id: "desktop-fast", provider: "test", contextWindow: 131072 }, { id: "desktop-wide", provider: "test", contextWindow: 1048576 }, { id: "far-away-large", provider: "other", contextWindow: 200000 }, { id: "far-away-mini", provider: "other", contextWindow: 128000 }]; },
  async *stream(messages, _tools, signal) {
    const user = messages.findLast(message => message.role === "user")?.content;
    if (typeof user === "string" && user.startsWith("Drive report: ")) {
      yield { type: "text_delta", delta: "Noted: Drive stopped before changing anything." };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (typeof user === "string" && user.startsWith("Thread report: ")) {
      yield { type: "text_delta", delta: user.includes("status: failed") ? "One thread stopped." : user.includes("still working: 0") ? "Ready, and it stayed inside its files." : "One thread is ready." };
      yield { type: "finish", reason: "stop" };
      return;
    }
    // A thread's chat opens on its brief; a note from the orchestrator may come after it.
    const opened = messages.find(message => message.role === "user")?.content;
    if (typeof opened === "string" && opened.startsWith("You're one of the threads")) {
      const index = opened.includes("Write the index"), credits = opened.includes("Write the credits");
      if (index || credits) {
        if (credits && creditsTries++ === 0) throw new Error("The stand-in model dropped the connection.");
        if (messages.at(-1)?.role === "tool") { yield { type: "text_delta", delta: index ? "Wrote threads-d.md with the index." : "Wrote threads-e.md with the credits." }; yield { type: "finish", reason: "stop" }; return; }
        yield { type: "tool_call_delta", index: 0, idDelta: `thread-${index ? "d" : "e"}-${creditsTries}`, nameDelta: "write_file", argumentsDelta: JSON.stringify(index ? { path: "threads-d.md", content: "# Index\n" } : { path: "threads-e.md", content: "# Credits\n" }) };
        yield { type: "finish", reason: "tool_calls" };
        return;
      }
      const second = opened.includes("Write the greeting"), third = opened.includes("Write the farewell");
      const toolResults = messages.filter(message => message.role === "tool").length;
      // The farewell thread asks before it writes: its question comes to the chat that started it.
      if (third && toolResults === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "thread-c-ask", nameDelta: "ask_user", argumentsDelta: JSON.stringify({ questions: [{ question: "Should the farewell be formal?", reason: "The brief doesn't say.", suggestions: ["Keep it friendly", "Make it formal"] }] }) };
        yield { type: "finish", reason: "tool_calls" };
        return;
      }
      if (second && toolResults === 0) {
        yield { type: "reasoning_delta", delta: "The greeting belongs in its own file, threads-b.md." };
        yield { type: "text_delta", delta: "Waiting on the gate before writing the greeting." };
        yield { type: "tool_call_delta", index: 0, idDelta: "thread-b-wait", nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: ["sh", "-c", `while [ ! -f '${threadGateFile}' ]; do sleep 0.1; done`] }) };
        yield { type: "finish", reason: "tool_calls" };
        return;
      }
      if (toolResults >= (second || third ? 2 : 1)) { yield { type: "text_delta", delta: third ? "Wrote threads-c.md with the farewell." : second ? "Wrote threads-b.md with the greeting." : "Wrote threads-a.md with the notes." }; yield { type: "finish", reason: "stop" }; return; }
      yield { type: "tool_call_delta", index: 0, idDelta: `thread-${third ? "c" : second ? "b" : "a"}`, nameDelta: "write_file", argumentsDelta: JSON.stringify(third ? { path: "threads-c.md", content: "# Bye\n" } : second ? { path: "threads-b.md", content: "# Hello\n" } : { path: "threads-a.md", content: "# Notes\n" }) };
      yield { type: "finish", reason: "tool_calls" };
      return;
    }
    if (user === threadNotePrompt) {
      if (threadNoteRound++ === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "note", nameDelta: "message_thread", argumentsDelta: JSON.stringify({ thread: "Write the greeting", purpose: "The person wants a warmer hello", text: "Keep the Hello heading, and add one friendly line under it." }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "Told the greeting thread." };
        yield { type: "finish", reason: "stop" };
      }
      return;
    }
    if (user === proposePrompt) {
      if (proposeRound++ === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "propose", nameDelta: "start_threads", argumentsDelta: JSON.stringify({ propose: true, threads: [
          { title: "Write the index", brief: "Add threads-d.md with an Index heading.", files: ["threads-d.md"] },
          { title: "Write the credits", brief: "Add threads-e.md with a Credits heading.", files: ["threads-e.md"] },
        ] }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "Two more jobs, one thread each. Nothing has started yet." };
        yield { type: "finish", reason: "stop" };
      }
      return;
    }
    if (user === threadsPrompt) {
      if (threadsRound++ === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "split", nameDelta: "start_threads", argumentsDelta: JSON.stringify({ threads: [
          { title: "Write the notes", brief: "Add threads-a.md with a Notes heading.", files: ["threads-a.md"] },
          { title: "Write the greeting", brief: "Add threads-b.md with a Hello heading.", files: ["threads-b.md"] },
          { title: "Write the farewell", brief: "Add threads-c.md with a Bye heading.", files: ["threads-c.md"] },
        ] }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "Three threads are on it, each in its own branch." };
        yield { type: "finish", reason: "stop" };
      }
      return;
    }
    if (user === missionPushPrompt) {
      // The mission's coder tries to publish, the one step that would ask.
      if (missionRound++ === 0) yield { type: "tool_call_delta", index: 0, idDelta: "mission-push", nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: ["git", "push", "origin", "HEAD"] }) };
      else yield { type: "text_delta", delta: "The push was declined; the branch waits for review." };
      yield { type: "finish", reason: missionRound === 1 ? "tool_calls" : "stop" };
      return;
    }
    if (_tools.some(tool => tool.name === "drive_ui")) {
      // Keep planning pending so the actual UI can exercise Pause/Resume/Stop.
      await new Promise<void>(resolve => {
        if (signal.aborted) resolve();
        else signal.addEventListener("abort", () => resolve(), { once: true });
      });
      signal.throwIfAborted();
      return;
    }
    if (String(messages[0]?.content).includes("planner for one software workspace")) {
      if (failSuggestions) throw new Error("Fixture suggestion service unavailable");
      // Late in the run Drive offers ideas, citing whatever signal it was given.
      const cited = offerIdeas ? (JSON.parse(String(messages.findLast(message => message.role === "user")?.content ?? "{}")).signals ?? [])[0]?.id : undefined;
      const proposals = cited ? ["Add tests for fuzzy search ranking", "Drop the unused sidebar sort helper", "Cache the file list between turns"].map((title, index) => ({
        kind: "tidy", title, why: "Fixture idea for the composer strip.", evidence: [cited], check: "bun test", minutes: 5 + index * 3, coders: 1, confidence: "high", value: 4 - index })) : [];
      yield { type: "tool_call_delta", index: 0, idDelta: "suggestions", nameDelta: "propose_next", argumentsDelta: JSON.stringify({ proposals }) };
      yield { type: "finish", reason: "tool_calls" };
      return;
    }
    if (messages[0]?.content?.includes("immutable coding-session checkpoints")) {
      yield { type: "text_delta", delta: JSON.stringify({ schemaVersion: 1, goal: "Continue desktop work", currentState: "Older turns summarized", constraints: [], decisions: [], files: [], validation: [], unresolved: [] }) };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (typeof user === "string" && user.startsWith("Compaction fixture")) {
      yield { type: "text_delta", delta: "Historical evidence. ".repeat(1200) };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (user === thinkingPrompt) {
      yield { type: "reasoning_delta", delta: thinkingText };
      await thoughtGate;
      if (signal.aborted) throw signal.reason;
      yield { type: "reasoning_delta", delta: "\n\nThe streamed update arrived." };
      await thoughtFinish;
      if (signal.aborted) throw signal.reason;
      yield { type: "text_delta", delta: "Thinking check complete." };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (user === followUp) {
      yield { type: "text_delta", delta: "The daemon is still working.\n\n" };
      await gate;
      if (signal.aborted) throw signal.reason;
      yield { type: "text_delta", delta: afterClose };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (user === overlapPrompt) {
      if (overlapRound === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "overlap-read", nameDelta: "read_file", argumentsDelta: JSON.stringify({ path: "notes.ts" }) };
        yield { type: "finish", reason: "tool_calls" };
      } else if (overlapRound === 1) {
        // Claude Code saves the file between this chat's read and its edit.
        writeFileSync(join(f.workspace, "notes.ts"), "export const note = 'theirs';\n");
        utimesSync(join(f.workspace, "notes.ts"), new Date(), new Date(Date.now() + 5_000));
        yield { type: "tool_call_delta", index: 0, idDelta: "overlap-edit", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "notes.ts", content: "export const note = 'mine';\n" }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "I'll ask Claude Code before changing notes.ts." };
        yield { type: "finish", reason: "stop" };
      }
      overlapRound++;
      return;
    }
    if (user === brokePrompt) {
      if (brokeRound++ === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "desktop-broke", nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: [process.execPath, "-e", "console.error('error: expected after, received before'); process.exit(1)", "check"] }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "The check fails now." };
        yield { type: "finish", reason: "stop" };
      }
      return;
    }
    if (user === habitPrompt) {
      // The same command every time: the fourth ask knows it's a habit.
      if (messages.at(-1)?.role === "tool") yield { type: "text_delta", delta: "Version checked." };
      else yield { type: "tool_call_delta", index: 0, idDelta: `habit-${Date.now()}`, nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: [process.execPath, "--version"] }) };
      yield { type: "finish", reason: messages.at(-1)?.role === "tool" ? "stop" : "tool_calls" };
      return;
    }
    if (user === steerPrompt) {
      // Holds its first step so the window can steer it mid-flight.
      await steerGate;
      yield { type: "tool_call_delta", index: 0, idDelta: "desktop-steer", nameDelta: "read_file", argumentsDelta: JSON.stringify({ path: "notes.ts" }) };
      yield { type: "finish", reason: "tool_calls" };
      return;
    }
    if (user === stretchPrompt) {
      // Three reads in a row, then held: the window shows them as one line.
      const round = stretchRound++;
      if (round === 0) yield { type: "tool_call_delta", index: 0, idDelta: "stretch-reads", nameDelta: "read_files", argumentsDelta: JSON.stringify({ files: [{ path: "notes.ts" }, { path: "hello.ts" }] }) };
      else if (round === 1) yield { type: "tool_call_delta", index: 0, idDelta: "stretch-read", nameDelta: "read_file", argumentsDelta: JSON.stringify({ path: "hello.ts" }) };
      else { await stretchGate; yield { type: "text_delta", delta: "Three files read." }; }
      yield { type: "finish", reason: round < 2 ? "tool_calls" : "stop" };
      return;
    }
    if (typeof user === "string" && user.includes(steerWords)) {
      yield { type: "text_delta", delta: "Looking in parser.ts instead." };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (typeof user === "string" && user.startsWith('Answer to your question "Which direction')) {
      yield { type: "text_delta", delta: "Scoping the test job then." };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (user === askPrompt) {
      const round = askRound++;
      if (round === 1) {
        // A step it takes past the question, so the question parks at the end.
        yield { type: "tool_call_delta", index: 0, idDelta: "desktop-ask-read", nameDelta: "read_file", argumentsDelta: JSON.stringify({ path: "notes.ts" }) };
        yield { type: "finish", reason: "tool_calls" };
      } else if (round === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "desktop-ask", nameDelta: "ask_user", argumentsDelta: JSON.stringify({ questions: [{ question: "Which direction do you want to take the CI failure now?", reason: "The last turn ended with a plan; I need your steer before acting.", suggestions: ["Scope the test job", "Fix the typecheck", "Paste the logs first"] }] }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        // Held while it has worked past the question.
        await askGate;
        yield { type: "text_delta", delta: "Everything left depends on your pick." };
        yield { type: "finish", reason: "stop" };
      }
      return;
    }
    if (user === previewPrompt) {
      if (previewRound++ === 0) {
        yield { type: "tool_call_delta", index: 0, idDelta: "desktop-preview", nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: [process.execPath, "serve.ts"], background: true }) };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "The site is running." };
        yield { type: "finish", reason: "stop" };
      }
      return;
    }
    if (user === aside) {
      // Asked again, the same message gets a different answer.
      yield { type: "text_delta", delta: asideAnswers++ ? `Asked again: another answer.\n\n${smokeTable}\n\nThe first one did most of it.` : asideDone };
      yield { type: "finish", reason: "stop" };
      return;
    }
    if (user === agentPrompt) {
      // Earlier turns in this chat have tool results too: only this turn's count.
      if (messages.slice(messages.findLastIndex(message => message.role === "user")).some(message => message.role === "tool")) { yield { type: "text_delta", delta: agentDone }; yield { type: "finish", reason: "stop" }; return; }
      yield { type: "tool_call_delta", index: 0, idDelta: "ask-agent", nameDelta: "subagent", argumentsDelta: JSON.stringify({ description: agentTask, prompt: agentAsk }) };
      yield { type: "finish", reason: "tool_calls" };
      return;
    }
    if (user === agentAsk) {
      yield { type: "reasoning_delta", delta: agentThought };
      if (messages.some(message => message.role === "tool")) { yield { type: "text_delta", delta: agentFound }; yield { type: "finish", reason: "stop" }; return; }
      yield { type: "tool_call_delta", index: 0, idDelta: "agent-read", nameDelta: "read_file", argumentsDelta: JSON.stringify({ path: "hello.ts" }) };
      yield { type: "finish", reason: "tool_calls" };
      return;
    }
    if (user !== prompt) {
      // NEXT can ask this processor for proposals independently of the coder.
      yield { type: "text_delta", delta: "{\"proposals\":[]}" };
      yield { type: "finish", reason: "stop" };
      return;
    }
    const operation = [
      { name: "edit_file", input: { path: "hello.ts", edits: [{ oldText: "'before'", newText: "'after'" }] } },
      { name: "run_command", input: { argv: [process.execPath, "run", "check"] } },
    ][round++];
    if (operation) {
      yield { type: "tool_call_delta", index: 0, idDelta: `desktop-operation-${round}`, nameDelta: operation.name, argumentsDelta: JSON.stringify(operation.input) };
      yield { type: "finish", reason: "tool_calls" };
    } else {
      yield { type: "text_delta", delta: `${completed}\n\n**Results**\n- Updated \`hello.ts\`.\n- Check passed.\n\nMath: $x^2 + y^2 = r^2$.\n\n\`\`\`typescript\nexport const greeting = 'after';\n\`\`\`\n` };
      yield { type: "finish", reason: "stop" };
    }
  },
}, { heartbeatSocket });
writeFileSync(join(f.workspace, "notes.ts"), "export const note = 'ours';\n");
writeFileSync(join(f.workspace, "hello.ts"), "export const greeting = 'before';\n");
writeFileSync(join(f.workspace, "package.json"), JSON.stringify({ name: "desktop-smoke", scripts: { check: "bun check.ts" } }));
writeFileSync(join(f.workspace, "site.html"), '<h1>Fieldnote preview</h1>\n<button id="save">Save</button>\n');
writeFileSync(join(f.workspace, "serve.ts"), "const server = Bun.serve({ port: 0, fetch: () => new Response('<h1>Fieldnote preview</h1><button id=\"save\">Save</button>', { headers: { 'content-type': 'text/html' } }) });\nconsole.log(`  \\u001b[32mLocal:\\u001b[39m http://localhost:${server.port}/`);\n");
writeFileSync(join(f.workspace, "check.ts"), "import {readFileSync} from 'node:fs';if(!readFileSync('hello.ts','utf8').includes(\"'after'\"))throw new Error('Wrong file');console.log('DESKTOP_CHECK_PASSED');\n");
const git = (...values: string[]) => execFileSync("git", ["-C", f.workspace, ...values], { stdio: "pipe" });
git("init", "-q", "-b", "master"); git("add", ".");
git("-c", "user.name=Desktop Test", "-c", "user.email=test@example.com", "commit", "-qm", "Fixture baseline");

let desktop: ElectronApplication | undefined, page!: Page;
let log = "";
async function until<T>(check: () => Promise<T>, label: string, timeout = 15_000): Promise<NonNullable<T>> {
  const deadline = Date.now() + timeout;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try { const value = await check(); if (value) return value as NonNullable<T>; } catch (error) { lastError = error; }
    await Bun.sleep(100);
  }
  throw new Error(`${label} did not settle: ${String(lastError ?? "condition false")}\n${log}`);
}
const evaluate = <T = unknown>(script: string, values: unknown[] = []): Promise<T> =>
  page.evaluate(({script, values}) => new Function(script).apply(null, values), {script, values});
async function click(action: string, expected: Record<string, unknown> = {}) {
  await until(async () => {
    const buttons = page.locator(`button[data-action="${action}"]`);
    for (const button of await buttons.all()) {
      const data = JSON.parse(await button.getAttribute("data-args") ?? "{}");
      if (Object.entries(expected).every(([key, value]) => data[key] === value) && await button.isVisible() && await button.isEnabled()) { await button.click(); return true; }
    }
    return false;
  }, `click ${action}`);
}
async function type(text: string) {
  // The daemon can finish a turn before the window hears of it; Enter while
  // the window still shows a running turn would queue the text instead.
  await until(() => evaluate<boolean>("return !document.querySelector('#send-label .stop-word');"), "composer idle");
  await page.locator("textarea").fill(text); await page.locator("textarea").press("Enter");
}
async function textIncludes(text: string) {
  // A turn scrolled out of view isn't drawn (content-visibility), so its
  // words count from the conversation's text.
  return until(() => page.evaluate(text => document.body.innerText.includes(text) || Boolean(document.getElementById("conversation")?.textContent?.includes(text)), text), `visible text ${text}`);
}
async function capture(name: string) {
  const bytes = await page.screenshot({ animations: "disabled" }), metadata = await sharp(bytes).metadata(), statistics = await sharp(bytes).stats();
  assert(metadata.width && metadata.width >= 900 && metadata.height && metadata.height >= 500);
  assert(statistics.channels.slice(0, 3).some(channel => channel.stdev > 5), "Nonblank Chromium rendering");
  writeFileSync(join(output, `${name}.png`), bytes);
}
async function open(workspace = false, welcome = false, extraEnv: Record<string, string> = {}) {
  desktop = await electron.launch({ ...(packagedExecutable ? { executablePath: resolve(packagedExecutable) } : {}), args: [...(packagedExecutable ? [] : [application]), `--user-data-dir=${join(f.root, "electron")}`, ...(workspace ? [`--workspace=${f.workspace}`] : []), `--server=${f.server.url}`], env: {
    // Solid unless a launch asks for glass (DEMESNE_GLASS="" leaves it on).
    ...f.env, XDG_CONFIG_HOME: join(f.home, ".config"), XDG_CACHE_HOME: join(f.home, ".cache"), DEMESNE_GLASS: "0", DEMESNE_START_ON_ASK: "1", ...extraEnv,
  }, timeout: 30_000 });
  desktop.process().stderr?.on("data", bytes => { log = (log + String(bytes)).slice(-64 * 1024); });
  page = await desktop.firstWindow();
  page.on("pageerror", error => { log += String(error); });
  if (welcome) {
    // No project yet: Home opens anyway, as Just a chat; there is no welcome page.
    await until(async () => (await page.locator("#composer-where").textContent().catch(() => ""))?.startsWith("Just a chat") ?? false, "the first launch lands on Home as Just a chat", 30_000);
    assert.equal(await evaluate("return document.getElementById('sidebar-sessions')?.dataset.workspace;"), "", "no project is shown before one is opened");
    assert.equal(await page.getByText("Open a project to get started", { exact: false }).count(), 0, "the welcome page is gone");
    await capture("00-home-no-project");
    // Stub only the OS picker result; project opening still goes through the
    // real preload, main process, and canonical host workspace validation.
    await desktop.evaluate(({ dialog }, workspace) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [workspace] });
    }, f.workspace);
    await page.locator("#sidebar-open-project").click();
  }
  await until(() => evaluate<boolean>("const editor=document.querySelector('textarea');return !!editor && editor.getBoundingClientRect().width>0 && document.body.innerText.includes('Desktop Test');"), "connected desktop project", 30_000);
  // Opening the project reloads the page, so this waits out the navigation.
  await until(() => evaluate<string>("return document.getElementById('sidebar-sessions')?.dataset.workspace;").then(value => value === f.workspace, () => false), "the sidebar shows the project");
  // A model with no name reads in words, not its raw id (after the reload settles).
  await until(() => page.locator("#composer-model").innerText().then(text => text.startsWith("Desktop Test"), () => false), "a model with no name reads in words, not its raw id");
  assert.equal(await page.locator("#composer-talk").isVisible(), process.platform === "darwin", "Talk (the Mac's Dictation) is in the Mac app only");
  assert.equal(await page.evaluate(() => typeof (window as any).require), "undefined", "No Node in the renderer");
  assert.equal(await page.evaluate(() => typeof (window as any).process), "undefined", "No process or environment in the renderer");
  // getLastWebPreferences is in Electron but not in its type declarations.
  const isolation = await desktop.evaluate(({ BrowserWindow }) => (BrowserWindow.getAllWindows()[0]!.webContents as unknown as { getLastWebPreferences(): Electron.WebPreferences }).getLastWebPreferences());
  assert(isolation.sandbox && isolation.contextIsolation && !isolation.nodeIntegration && !isolation.webviewTag);
  if (process.platform === "linux") {
    assert.equal(await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isMenuBarVisible()), false, "Linux has no visible native menu bar");
    await page.keyboard.press("Alt");
    assert.equal(await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isMenuBarVisible()), false, "Alt cannot restore the Linux menu bar");
  }
  const zoom = await desktop.evaluate(({ BrowserWindow, Menu }) => {
    const item = Menu.getApplicationMenu()!.items.find(item => item.label === "View")!.submenu!.items.find(item => item.label === "Zoom In")!;
    item.click();
    return BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor();
  });
  assert.equal(zoom, 1.1, "Native zoom menu is connected");
  await desktop.evaluate(({ Menu }) => Menu.getApplicationMenu()!.items.find(item => item.label === "View")!.submenu!.items.find(item => item.label === "Actual Size")!.click());
}
/// After a launch: Home as Just a chat, then the chat from its project's line.
async function reopenChat(id: string) {
  await until(async () => (await page.locator("#composer-where").textContent())?.startsWith("Just a chat") ?? false, "launch lands on Home as Just a chat");
  const row = page.locator(`.sidebar-session[data-args*='${id}']`);
  if (!(await row.isVisible())) await click("project-toggle", { path: f.workspace });
  await row.click();
}
async function close() {
  if (!desktop) return;
  const closing = desktop; desktop = undefined;
  // Exercise the normal quit path, including host EOF and Drive handoff.
  await closing.close();
}
let sessionId = "";
try {
  await open(false, true);
  await capture("01-start");
  // An idle project opens prompt-first, even if Drive has ideas for it.
  await page.getByPlaceholder("Ask about this project…").waitFor();
  assert.match(await page.locator("#home-when").innerText(), /^\S+ (morning|afternoon|evening|night)$/);
  assert.equal(await page.locator("#home-when + h1").count(), 1, "time is directly above the greeting");
  assert.equal(await page.locator("#hero .away, #hero .hero-eyebrow svg").count(), 0, "no idle summary or decorative label");
  assert(await page.locator("#hero .intro + #hero-composer textarea").isVisible(), "the shared composer follows the greeting");
  assert.equal(await page.locator(".hero-map, .land").count(), 0, "the map is gone");
  await type(thinkingPrompt);
  // Thinking is never shown: no row, no trace, only the working line.
  await until(() => page.locator(".working-line").last().isVisible(), "the turn works");
  assert.equal(await page.locator("#conversation .thinking").count(), 0, "no thinking row or trace");
  assert.equal(await page.getByText("First reasoning paragraph.").count(), 0, "the reasoning text never reaches the window");
  // While it thinks, the working line under the turn carries the cube and the silver words.
  const working = page.locator(".working-line").last();
  assert((await working.locator(".cube-mark svg polygon").count()) >= 8, "the working cube draws its cubelets");
  // The turning cube parts past its 12px box; nothing around it may cut it off.
  assert.equal(await working.locator(".cube-mark").evaluate((mark) => {
    const box = mark.getBoundingClientRect();
    for (let node = mark.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node), clip = node.getBoundingClientRect();
      if ((/paint|strict|content/.test(style.contain) || style.overflow !== "visible") && (box.left - 5 < clip.left || box.right + 5 > clip.right || box.top - 5 < clip.top || box.bottom + 5 > clip.bottom)) return node.className || node.tagName;
    }
    return "";
  }), "", "the working cube has room to turn");
  // It sits in the answer mark's column and the words line up with the answer text.
  const [markBox, wordsBox] = await Promise.all([working.locator(".wl-mark").boundingBox(), working.locator(".wl-line").boundingBox()]);
  const answerBox = await page.locator(".answer").first().boundingBox().catch(() => null);
  assert(markBox && wordsBox && Math.abs(markBox.width - 20) < 0.5 && Math.abs(wordsBox.x - markBox.x - 32) < 0.5, `the cube has the mark's 20px column, the words start 32px in: ${JSON.stringify({ markBox, wordsBox })}`);
  if (answerBox) assert(Math.abs(answerBox.x - markBox!.x) < 0.5, "the cube sits under the answer's mark");
  assert.equal(await page.locator("#sidebar-sessions .cube-mark").count(), 0, "the cube belongs in the conversation");
  const selectedChat = page.locator("#sidebar-sessions .sidebar-session.selected");
  assert((await selectedChat.getAttribute("aria-label"))?.includes("working"), "working state remains available to screen readers");
  assert.equal(await selectedChat.locator(".sidebar-session-mark.working, .sidebar-say-state").count(), 0, "no duplicate working indicator or label on the selected row");
  const titleInset = () => selectedChat.evaluate(row => row.querySelector(".sidebar-session-name")!.getBoundingClientRect().left - row.getBoundingClientRect().left);
  const workingInset = await titleInset();
  const markerEnd = await selectedChat.evaluate(row => { const mark = getComputedStyle(row, "::after"); return parseFloat(mark.left) + parseFloat(mark.width); });
  assert(workingInset > markerEnd, "the selection marker stays to the left of the working title");
  assert.equal((await working.locator(".wl-words:not(.wl-copy) .wl-word:not(.out)").innerText()).trim(), "Thinking", "a thought without headings says Thinking");
  await until(() => page.locator("#app").getAttribute("class").then(value => value?.includes("rim-work") ?? false), "a working turn runs a light along the panel's rim");
  assert.equal(await page.locator("#workspace-tabs .bar-tab.on .sidebar-session-mark.working").count(), 0, "the open tab does not repeat the working indicator");
  assert((await page.locator("#workspace-tabs .bar-tab.on [role=tab]").getAttribute("title"))!.endsWith("· Working"), "the tab's tooltip says it works");
  await capture("01-thinking-cube");
  nextThought();
  await Bun.sleep(150);
  assert.equal(await page.getByText("The streamed update arrived.").count(), 0, "streamed reasoning stays out of the window");
  finishThought();
  await textIncludes("Thinking check complete.");
  await page.locator("textarea").fill("");
  await page.locator("textarea").press("ArrowUp");
  assert.equal(await page.locator("textarea").inputValue(), thinkingPrompt, "Up recalls the last prompt into an empty composer");
  await page.locator("textarea").fill("Keep this draft");
  await page.locator("textarea").press("ArrowUp");
  assert.equal(await page.locator("textarea").inputValue(), "Keep this draft", "Up never replaces an existing draft");
  await page.locator("textarea").fill("");
  // A big paste folds into one chip instead of a wall of text; × takes it back.
  await page.locator("textarea").evaluate((editor) => {
    const data = new DataTransfer();
    data.setData("text/plain", Array.from({ length: 40 }, (_, i) => `log line ${i + 1}`).join("\n"));
    editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const pasteChip = page.locator("#attach-row .att.paste");
  await until(() => pasteChip.isVisible(), "a big paste folds into a chip");
  assert.equal((await pasteChip.innerText()).replace(/\s+/g, " ").replace("×", "").trim(), "TXT Pasted text · 40 lines", "the chip counts the lines");
  assert.equal(await page.locator("textarea").inputValue(), "", "the paste stays out of the text box");
  await pasteChip.getByRole("button", { name: "Remove the pasted text" }).click();
  await until(() => pasteChip.count().then(n => n === 0), "× takes the paste back");
  await click("toggle-steps");
  assert.equal(await page.locator("#conversation .thinking").count(), 0, "opened steps show no thinking either");
  await click("toggle-steps");
  // A project chat that uses no other card has only the environment card on the right (pass 173 A).
  assert.deepEqual(await evaluate<string[]>("return [...document.querySelectorAll('#cards > .card')].map(card => card.dataset.card);"), ["where"], "a chat that uses no card has only Where on the right");
  // Native notifications: record them in the main process, and look away from the window.
  // The Dock's working bar: record what the window sets.
  await desktop!.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]!; (globalThis as any).progress = []; w.setProgressBar = (value: number) => { (globalThis as any).progress.push(value); }; });
  await desktop!.evaluate(({ Notification }) => { (globalThis as any).banners = []; Notification.isSupported = () => true; Notification.prototype.show = function () { (globalThis as any).banners.push({ title: this.title, body: this.body, actions: this.actions.map(action => action.text) }); }; });
  await page.evaluate(() => { document.hasFocus = () => false; });
  await type(prompt);
  await until(() => evaluate<boolean>("return Array.from(document.querySelectorAll('#approval .approval-row')).some(element => element.textContent.includes(arguments[0]));", ["Edit"]), "file approval visible");
  await until(() => desktop!.evaluate(() => (globalThis as any).banners as { body: string }[]).then(banners => banners.some(banner => banner.body.startsWith("Wants to edit"))), "an unfocused waiting approval sends a native notification");
  assert.deepEqual((await desktop!.evaluate(() => (globalThis as any).banners as { body: string; actions: string[] }[])).find(banner => banner.body.startsWith("Wants to edit"))!.actions, ["Allow once", "Deny"], "the approval's banner can answer it");
  await page.evaluate(() => { delete (document as any).hasFocus; });
  await capture("02-file-approval");
  // New chat lands on Home as Just a chat; the where word under the
  // composer unfolds its choices in place and puts it in the project.
  await click("new-session");
  await until(async () => (await page.locator("#composer-where").textContent())?.startsWith("Just a chat") ?? false, "a new chat is Just a chat");
  assert.equal(await page.locator(".intro p.away").count(), 0, "Just a chat has no project news");
  assert(await page.getByPlaceholder("Ask anything…").isVisible(), "plain Home retains its own prompt");
  await click("where-toggle");
  await capture("02b-where");
  await click("where-pick", { path: f.workspace });
  await until(() => page.locator(".intro p.away").isVisible(), "a new chat in the project shows the start screen");
  assert((await page.locator("#composer-where").textContent())?.startsWith("in "), "the where word names the project");
  // Home says which chat waits on you and on what; its phrase unfolds the
  // approval right there, and Allow answers it without opening the chat.
  const waitingPhrase = page.locator(".intro p.away .away-link.warn");
  await until(() => page.locator(".intro p.away").innerText().then(text => text.includes("is waiting on your yes to edit hello.ts")), "Home names the chat waiting on you", 20_000);
  await waitingPhrase.click();
  const homeApproval = page.locator(".away-fold .approval-row");
  await until(() => homeApproval.isVisible(), "the phrase unfolds the approval in place");
  assert((await homeApproval.innerText()).includes("hello.ts"), "the row names the file");
  await capture("02-home-away");
  // Pick up goes back to the last chat, with the last thing you asked there.
  assert((await page.locator("#hero-composer + #home-after .hero-pick").innerText()).includes("Pick up"), "Pick up stays available after the composer");
  await homeApproval.locator('[data-action="away-permission"]', { hasText: "Allow" }).click();
  await until(() => homeApproval.count().then(count => count === 0), "Allow folds the row");
  await page.locator(".hero-pick").click();
  await until(() => evaluate<boolean>("return Array.from(document.querySelectorAll('#approval .approval-row')).some(element => element.textContent.includes(arguments[0]));", ["Run"]), "command approval visible");
  assert.equal(await page.locator("#approval .approval-row code").innerText(), "bun run check", "the row names the command by its program");
  assert((await page.locator("#approval .approval-row code").getAttribute("title"))!.includes("not sandboxed"), "where it runs is on hover");
  assert.equal(await page.locator("#approval .approval-show, #approval .approval-fold").count(), 0, "a command has nothing to unfold");
  await until(() => page.locator(".tool-row.waiting .target").innerText().then(text => text === "bun run check"), "the waiting step names the command");
  assert.equal(await page.evaluate(() => { const row = document.querySelector("#approval .approval-row")!; return row.scrollWidth <= row.clientWidth; }), true, "the row fits its width");
  await until(() => page.locator("#app").getAttribute("class").then(value => value?.includes("rim-wait") ?? false), "waiting on you holds an amber arc on the rim");
  await until(() => page.locator("#workspace-tabs .bar-tab.on .sidebar-session-mark.warn").count().then(count => count === 1), "the open tab's dot turns amber");
  assert((await page.locator("#workspace-tabs .bar-tab.on [role=tab]").getAttribute("title"))!.endsWith("Waiting on you · run bun run check?"), "the tab's tooltip says what it waits for");
  await capture("02-command-approval");
  await desktop!.evaluate(() => { (globalThis as any).banners = []; });
  await page.evaluate(() => { document.hasFocus = () => false; });
  await click("permission", { decision: "allow_once" });
  await textIncludes(completed);
  assert.equal(await titleInset(), workingInset, "the title does not shift when inference finishes");
  await until(() => desktop!.evaluate(() => (globalThis as any).banners as { body: string }[]).then(banners => banners.some(banner => banner.body === "Finished")), "completion notifies by default while unfocused");
  await until(() => desktop!.evaluate(() => (globalThis as any).progress as number[]).then(values => values.includes(2) && values.at(-1) === -1), "the Dock shows the turn working, then nothing once it's done");
  await page.evaluate(() => { delete (document as any).hasFocus; });
  assert.equal(readFileSync(join(f.workspace, "hello.ts"), "utf8"), "export const greeting = 'after';\n");
  const sessions = await f.client.listSessions();
  const completedSession = sessions.find(item => item.turns.some(turn => turn.content === prompt));
  assert(completedSession, "The desktop submitted its turn to the real daemon");
  sessionId = completedSession.id;
  assert.equal(completedSession.turns.at(-1)?.status, "completed");
  const commands = await f.client.commands(sessionId);
  assert(commands.commands.some(command => command.status === "completed" && command.exitCode === 0 && command.stdout.includes("DESKTOP_CHECK_PASSED")), "Approved command output was recorded");
  // Math renders once KaTeX has loaded, which can land after the words.
  await until(() => evaluate<boolean>("return !!document.querySelector('.katex') && !!document.querySelector('pre code');"), "Markdown, code and math rendered in Chromium");
  const turnId = completedSession.turns.at(-1)!.id;
  // The edge is a timeline: a long chat shows its shape on the panel's right edge.
  // Padding grows the conversation without changing its content box, so a scroll tells the edge.
  await page.evaluate(() => { document.getElementById("conversation")!.style.paddingBottom = "1600px"; const stage = document.getElementById("stage")!; stage.scrollTop = stage.scrollHeight; });
  await until(() => page.locator("#timeline").isVisible(), "a long chat has a timeline edge");
  await page.locator("#timeline").hover();
  await until(() => page.locator("#timeline .tl-m.you").count().then(count => count >= 2), "the timeline marks each message you sent");
  assert(await page.locator("#timeline .tl-m.answer").count() >= 1, "answers are rings on the timeline");
  assert(await page.locator("#timeline .tl-m.edit").count() >= 1, "the turn that edited hello.ts is a green tick");
  const youMark = await page.locator("#timeline .tl-m.you").last().boundingBox();
  await page.mouse.move(youMark!.x + youMark!.width / 2, youMark!.y + youMark!.height / 2);
  await until(() => page.locator("#timeline .tl-label").innerText().then(text => text.includes("Desktop smoke: update hello.ts")), "pointing at a mark names it");
  await capture("02d-timeline");
  await page.evaluate(() => { document.getElementById("stage")!.scrollTop = document.getElementById("stage")!.scrollHeight; });
  await page.mouse.click(youMark!.x + youMark!.width / 2, youMark!.y + youMark!.height / 2);
  await until(() => page.evaluate((id) => { const ask = document.querySelector(`#turn-${id} .request`)!.getBoundingClientRect(), stage = document.getElementById("stage")!.getBoundingClientRect(); return ask.top >= stage.top - 2 && ask.top < stage.top + 120; }, turnId), "clicking a mark goes to that message");
  await page.mouse.move(400, 300);
  await page.evaluate(() => { document.getElementById("conversation")!.style.paddingBottom = ""; });
  await until(() => page.locator(".sidebar-session[aria-current='page']").innerText().then(text => text.includes("Desktop smoke")), "sidebar tracks the current conversation title");
  await page.getByRole("searchbox", { name: "Search chats and projects" }).fill("no-such-conversation");
  await textIncludes("No matching conversations");
  await page.getByRole("searchbox", { name: "Search chats and projects" }).press("Escape");
  assert.equal(await page.getByRole("searchbox", { name: "Search chats and projects" }).inputValue(), "", "Escape clears the search");
  await until(() => page.locator(".sidebar-session[aria-current='page']").isVisible(), "the list is back after search");
  assert(await page.locator("#drive-page").count() === 0, "Drive has no page");
  // Projects stay visible, and each project owns a collapsible list of chats.
  assert.equal(await page.locator("#desktop-project-button, #sidebar-open-folder, #sidebar-branches").count(), 0, "The sidebar names the project once, in its group");
  assert((await page.locator(".sidebar-project.active .sidebar-project-name").getAttribute("title"))?.startsWith(f.workspace), "The project's line carries its folder");
  await page.getByRole("searchbox", { name: "Search chats and projects" }).focus();
  await until(() => page.locator("#sidebar-projects").isVisible(), "projects are visible");
  // ⌘K is Search: the row itself becomes the field.
  await page.locator("textarea").focus();
  await page.keyboard.press("Control+k");
  await until(() => evaluate<boolean>("return document.activeElement?.id === 'sidebar-search';"), "Ctrl+K puts you in Search");
  await page.getByRole("searchbox", { name: "Search chats and projects" }).press("Escape");
  assert(await page.locator("#sidebar-projects").isVisible(), "projects stay visible after search");
  // The project's whole line is its fold, its folder shut or open with it.
  const projectToggle = page.locator(".sidebar-project.active .sidebar-project-name");
  assert.equal(await page.locator(".sidebar-project-toggle").count(), 0, "no separate chevron: the line folds");
  await projectToggle.click();
  assert.equal(await projectToggle.getAttribute("aria-expanded"), "false");
  assert(!await page.locator(".sidebar-session[aria-current='page']").isVisible(), "collapsing a project hides its chats");
  await page.reload();
  await until(() => page.locator(".sidebar-project.active .sidebar-project-name").getAttribute("aria-expanded").then(value => value === "false"), "project collapse persists across reload");
  await projectToggle.click();
  assert(await page.locator(".sidebar-session[aria-current='page']").isVisible(), "expanding restores its chats");
  // A settled chat carries no mark; double-clicking its title renames it in place.
  assert.equal(await page.locator(".sidebar-session:not([aria-current]) .sidebar-session-mark").evaluateAll(marks => marks.filter(mark => getComputedStyle(mark).visibility === "visible").length), 0, "Settled chats carry no mark");
  await page.getByRole("button", { name: "Toggle sidebar", exact: true }).click();
  assert.equal(await page.locator("#desktop-toggle-sidebar").getAttribute("aria-expanded"), "false");
  // Folded, the sidebar is a quiet strip (pass 129 A): your open chats as
  // tiles, a label beside an icon on hover, and nothing slides out.
  assert(await page.locator(".sidebar-rail").isVisible(), "The folded sidebar is a rail");
  assert(!await page.locator("#sidebar-sessions").isVisible(), "The rail hides the list");
  await until(() => page.locator("#rail-chats .rail-chat").count().then(count => count >= 1), "the strip shows the open chats");
  assert.equal(await page.locator("#rail-chats .rail-chat.on").count(), 1, "the chat you're in is marked on the strip");
  // The strip may still be sliding in from the fold, so a hover at its
  // first position can land on the panel instead. Hover again on each try
  // (the label fades in after a short delay) until the label shows.
  await page.bringToFront();
  await until(async () => {
    await page.locator("#rail-search").hover();
    return page.locator("#rail-search").evaluate(button => getComputedStyle(button, "::after").opacity === "1");
  }, "hovering an icon shows its label");
  assert.equal(await page.locator("#rail-search").getAttribute("data-tip"), "Search chats");
  const rail = await page.locator(".sidebar-rail").boundingBox();
  await page.mouse.move(rail!.x + rail!.width / 2, rail!.y + rail!.height - 160);
  await page.waitForTimeout(700);
  assert(!await page.locator("#sidebar-sessions").isVisible(), "resting on the strip slides nothing out");
  await capture("02-rail");
  await page.locator("#desktop-toggle-sidebar").click();
  assert.equal(await page.locator("#desktop-toggle-sidebar").getAttribute("aria-expanded"), "true", "the toggle unfolds it");
  // Rest on a chat: after a moment its card says where it stands.
  await page.locator(".sidebar-session[aria-current='page']").hover();
  const glance = page.locator("#sidebar-glance");
  await glance.waitFor();
  const glanceText = await glance.innerText();
  assert.match(glanceText, /Branch\s+master/, `the card names the branch: ${glanceText}`);
  assert.match(glanceText, /Last turn\s+\+1 −1 · 1 file/, `and what the last turn changed: ${glanceText}`);
  assert.match(glanceText, /Model\s+Desktop Test · \d+% context/, `and the model and its context: ${glanceText}`);
  assert.match(glanceText, /Last: “/, `and its last line: ${glanceText}`);
  assert.equal(await page.locator(".sidebar-session[aria-current='page']").getAttribute("title"), null, "the card replaces the native tooltip");
  await capture("02-glance");
  await page.mouse.move(600, 400);
  await until(() => glance.count().then(count => count === 0), "the card goes when the pointer leaves");
  assert.equal(await page.locator("#desktop-toggle-sidebar").getAttribute("aria-expanded"), "true");
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await page.getByRole("heading", { name: /^Good (morning|afternoon|evening)(, .+)?$/ }).waitFor();
  await until(() => page.locator("#workspace-title").innerText().then(text => text === "New chat"), "the top bar's tab says New chat");
  const homeControls = await page.locator("#composer").evaluate(form => {
    const box = form.querySelector<HTMLElement>(".composer-box")!;
    const bar = form.querySelector<HTMLElement>(".composer-bar")!;
    const boxRect = box.getBoundingClientRect(), barRect = bar.getBoundingClientRect();
    const boxStyle = getComputedStyle(box), barStyle = getComputedStyle(bar);
    return {
      // The textbox's existing 1px outset ring is outside its DOM rectangle.
      leftDelta: Math.abs(boxRect.left - 1 - barRect.left),
      rightDelta: Math.abs(boxRect.right + 1 - barRect.right),
      boxRadius: boxStyle.borderBottomLeftRadius,
      leftRadius: barStyle.borderBottomLeftRadius,
      rightRadius: barStyle.borderBottomRightRadius,
      edge: barStyle.boxShadow,
      borderWidth: barStyle.borderBottomWidth,
      formRadius: getComputedStyle(form).borderBottomLeftRadius,
    };
  });
  assert(homeControls.leftDelta < 1 && homeControls.rightDelta < 1, "Home controls align with both painted textbox edges, including its ring");
  assert.notEqual(homeControls.boxRadius, "0px", "the textbox has rounded corners");
  assert.equal(homeControls.leftRadius, homeControls.boxRadius, "Home controls match the textbox's lower-left radius");
  assert.equal(homeControls.rightRadius, homeControls.boxRadius, "Home controls match the textbox's lower-right radius");
  assert.equal(homeControls.formRadius, homeControls.boxRadius, "the Home glass background is rounded too");
  assert.equal(homeControls.edge, "none", "Home controls do not add a border ring");
  assert.equal(homeControls.borderWidth, "0px", "Home controls stay borderless");
  await capture("02-home-composer");
  // The empty chat is the composer, not a row: New chat above already names
  // it, so Chats only lists conversations that have a turn.
  assert.equal(await page.locator("#sidebar-projects .sidebar-session", { hasText: "New chat" }).count(), 0, "An empty chat is not listed under Chats");
  await type(aside);
  await textIncludes(asideDone);
  // Ask again: the same message answered once more; the answers share one
  // spot with ‹ 1 of 2 ›, and the one left showing is what the chat goes on from.
  const askAgain = page.locator("#conversation .ask-again").last();
  await until(() => askAgain.isVisible(), "the last answer offers Ask again");
  assert.equal((await askAgain.innerText()).trim(), "Ask again", "same model: plain Ask again");
  await askAgain.click();
  await textIncludes("Asked again: another answer.");
  const table = page.locator("#conversation .md-table").last();
  await table.waitFor();
  assert.equal(await table.locator("thead th").nth(1).evaluate(node => node.className), "md-center", "the Markdown's :---: centres its column");
  assert.equal(await table.locator("tbody td").nth(2).evaluate(node => getComputedStyle(node).textAlign), "right", "a column of numbers lines up on the right");
  assert.equal(await table.locator("tbody td").first().evaluate(node => getComputedStyle(node).textAlign), "left", "words stay on the left");
  assert(await table.locator(".md-scroll").evaluate(node => node.scrollWidth > node.clientWidth), "a wide table scrolls sideways instead of wrapping");
  assert.equal(await table.locator("tbody tr").first().evaluate(node => node.getBoundingClientRect().height < 40), true, "each row keeps one line");
  await table.hover();
  await until(() => table.locator(".md-table-tools").evaluate(node => getComputedStyle(node).opacity === "1"), "Copy and CSV show on hover");
  await capture("02-table");
  await table.locator(".md-table-tools button", { hasText: "CSV" }).click();
  await until(() => table.locator(".md-table-tools button", { hasText: "Copied" }).count().then(count => count === 1), "CSV copies the table");
  await until(() => page.locator("#conversation .versions .version-n").last().innerText().then(text => text === "2 of 2", () => false), "the answers share one spot");
  assert.equal(await page.locator("#conversation").innerText().then(text => text.includes(asideDone)), false, "only the answer showing takes the spot");
  await until(() => page.getByRole("button", { name: "Earlier answer" }).isEnabled(), "‹ goes back once the answer settles");
  await page.getByRole("button", { name: "Earlier answer" }).click();
  await textIncludes(asideDone);
  await until(() => page.locator("#conversation .versions .version-n").last().innerText().then(text => text === "1 of 2", () => false), "‹ leaves the first answer showing");
  await capture("02-ask-again");
  await until(() => page.locator("#sidebar-projects .sidebar-item").count().then(count => count === 2), "the second conversation joins the list once it has a turn");
  // It is Just a chat: listed under Just a chat below the projects, and it
  // ends with one quiet line that can move it into a project.
  await until(() => page.locator("#sidebar-chats .sidebar-item").count().then(count => count === 1), "a plain chat is listed under Just a chat");
  await until(() => page.locator("#plain-line .plain-note").isVisible(), "a plain chat ends with Move to a project");
  await click("where-move");
  await until(() => page.locator("#plain-line .where-opt").first().isVisible(), "Move to a project unfolds the projects");
  await capture("02-plain-chat");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#plain-line .where-opt").count().then(count => count === 0), "Esc folds the projects");
  await page.locator(`.sidebar-session[data-args*='${sessionId}']`).click();
  await textIncludes(completed);
  await page.locator(`.sidebar-session[data-args*='${sessionId}'] .sidebar-session-name`).dblclick();
  const renameLook = await page.locator(".sidebar-rename input").evaluate(node => { const style = getComputedStyle(node); return style.borderTopWidth + style.boxShadow + style.backgroundColor; });
  assert.equal(renameLook, "0pxnonergba(0, 0, 0, 0)", "the name is edited on the row, with no box or ring");
  await capture("02-rename");
  await page.locator(".sidebar-rename input").fill("Desktop smoke, renamed");
  await page.locator(".sidebar-rename input").press("Enter");
  await until(async () => (await f.client.getSessionState(sessionId)).session.title === "Desktop smoke, renamed", "double-click renames the chat in place");
  await until(() => page.locator(`.sidebar-session[data-args*='${sessionId}']`).innerText().then(text => text.includes("renamed")), "the row shows its new title");
  // Ctrl+Tab steps to the other chat and Ctrl+Shift+Tab steps back.
  const current = () => page.locator(".sidebar-session[aria-current='page']").getAttribute("data-args");
  await page.locator("textarea").focus();
  await page.keyboard.press("Control+Tab");
  await until(async () => !(await current())?.includes(sessionId), "Ctrl+Tab opens the next chat");
  await page.keyboard.press("Control+Shift+Tab");
  await until(async () => (await current())?.includes(sessionId), "Ctrl+Shift+Tab opens the one before");
  await textIncludes(completed);
  // The top bar is the open chats as tabs: the tab you're on shows its chat's
  // title, Ctrl+2 goes to the second, Ctrl+W closes one without stopping it,
  // and Ctrl+Shift+T brings it back where it was.
  const tabs = page.locator("#workspace-tabs .bar-tab[data-tab]");
  assert.equal(await tabs.count(), 2, "both chats are open as tabs");
  await until(() => page.locator("#workspace-title").innerText().then(text => text === "Desktop smoke, renamed"), "the tab you're on shows the chat's title");
  await capture("02-tabs");
  await page.keyboard.press("Control+2");
  await until(async () => !(await current())?.includes(sessionId), "Ctrl+2 opens the second tab");
  await page.keyboard.press("Control+W");
  await until(() => tabs.count().then(count => count === 1), "Ctrl+W closes the tab");
  await until(async () => (await current())?.includes(sessionId), "closing hands over to the tab beside it");
  assert.equal(await page.locator("#sidebar-projects .sidebar-item").count(), 2, "a closed tab's chat stays in the sidebar");
  await page.keyboard.press("Control+Shift+T");
  await until(() => tabs.count().then(count => count === 2), "Ctrl+Shift+T reopens the tab");
  await until(async () => !(await current())?.includes(sessionId), "and goes to it");
  await page.keyboard.press("Control+1");
  await until(async () => (await current())?.includes(sessionId), "Ctrl+1 goes back to the first tab");
  await textIncludes(completed);
  // Bring it back later: right-click the chat, and a few times unfold under it;
  // the chat leaves the list until then, and comes back in its project saying "back now".
  const asideRow = page.locator(`#sidebar-projects .sidebar-item:not(:has([data-args*='${sessionId}']))`).first();
  const asideId = JSON.parse(await asideRow.locator(".sidebar-session").getAttribute("data-args") ?? "{}").id as string;
  await asideRow.hover();
  assert.deepEqual(await asideRow.locator(".sidebar-row-actions button").evaluateAll((all) => all.map((one) => one.className.split(" ")[0])), ["sidebar-pin", "sidebar-delete"], "pointing at a chat shows Pin and Archive, nothing else");
  assert.equal(await asideRow.locator(".sidebar-session-age").count(), 0, "a quiet chat is only its title: no time on the row");
  await asideRow.locator(".sidebar-session").click({ button: "right" });
  await page.locator("#row-menu .row-menu-item", { hasText: "Bring it back later" }).click();
  await page.locator(".sidebar-back-line .sidebar-back-opt", { hasText: "in an hour" }).waitFor();
  await capture("02-bring-back");
  await page.locator(".sidebar-back-line .sidebar-back-opt", { hasText: "in an hour" }).click();
  await until(() => page.locator(`.sidebar-session[data-args*='${asideId}']`).count().then(count => count === 0), "the chat leaves the list until then");
  assert.ok(Date.parse((await f.client.getSessionState(asideId)).session.backAt ?? "") > Date.now() + 3_500_000, "for an hour");
  await page.evaluate((id) => (window as unknown as { demesne: { request: (method: string, args: unknown) => Promise<unknown> } }).demesne.request("bring-back", { id: id.aside, sessionId: id.current, at: new Date(Date.now() - 1000).toISOString() }), { aside: asideId, current: sessionId });
  const backRow = page.locator(`#sidebar-projects .sidebar-session[data-args*='${asideId}']`);
  await until(() => backRow.innerText().then(text => text.includes("back now")).catch(() => false), "once due it is back in its project, saying so");
  await capture("02-back-now");
  await backRow.click();
  await until(async () => !(await f.client.getSessionState(asideId)).session.backAt, "opening it ends its coming back");
  await until(() => backRow.innerText().then(text => !text.includes("back now")), "and it stops saying so");
  await page.locator(`.sidebar-session[data-args*='${sessionId}']`).click();
  await textIncludes(completed);
  // Its pull request on the row: #287 where the time was, a blue dot for the
  // review since; the number unfolds it, Hand it to the chat puts it in the
  // composer, and merged turns it purple with Archive.
  ghPullRequest("OPEN");
  await f.client.updateSession(asideId, { prUrl: "https://github.com/demesne/fieldnote/pull/287" });
  await page.locator(`:is(#sidebar-sessions, #sidebar-chats) .sidebar-session[data-args*='${asideId}']`).click();
  await textIncludes(asideDone);
  await page.locator(`:is(#sidebar-sessions, #sidebar-chats) .sidebar-session[data-args*='${sessionId}']`).click();
  await textIncludes(completed);
  const prRow = page.locator(`:is(#sidebar-sessions, #sidebar-chats) .sidebar-item:has(.sidebar-session[data-args*='${asideId}'])`).first();
  await prRow.locator(".sidebar-pr.new", { hasText: "#287" }).waitFor();
  await page.mouse.move(600, 400);
  await capture("02-pr-row");
  await prRow.locator(".sidebar-pr").click();
  await page.locator(".sidebar-pr-line", { hasText: "2 new on #287" }).waitFor();
  assert.ok(await page.locator(".sidebar-pr-line", { hasText: "mike: The peek opens too soon." }).isVisible(), "the review's words unfold");
  assert.equal(await prRow.locator(".sidebar-pr-dot").count(), 0, "looking at it clears the dot");
  await capture("02-pr-news");
  await page.keyboard.press("Enter");
  await until(async () => (await current())?.includes(asideId), "Hand it to the chat opens the chat");
  await until(() => page.locator("textarea").inputValue().then(value => value.startsWith("Pull request #287") && value.includes("The peek opens too soon.")), "the news waits in the composer");
  await page.locator("textarea").fill("");
  await page.locator(`:is(#sidebar-sessions, #sidebar-chats) .sidebar-session[data-args*='${sessionId}']`).click();
  await textIncludes(completed);
  ghPullRequest("MERGED");
  await prRow.locator(".sidebar-pr").click();
  await page.locator(".sidebar-pr-line", { hasText: "Merged" }).locator(".sidebar-back-opt", { hasText: "Archive" }).waitFor();
  await prRow.locator(".sidebar-pr.merged").waitFor();
  await capture("02-pr-merged");
  await prRow.locator(".sidebar-pr").click();
  await until(() => page.locator(".sidebar-pr-line").count().then(count => count === 0), "the number folds it again");
  // Each row deletes itself from the sidebar, without a menu or a dialog;
  // the list closes up and never shows more than six. ⌘Z brings it back
  // while it waits to be archived.
  const before = await page.locator("#sidebar-projects .sidebar-item").count();
  // Empty chats (the map step opened one) are kept by the daemon but not listed.
  const kept = (await f.client.listSessions()).length;
  const other = page.locator(`#sidebar-projects .sidebar-item:not(:has([data-args*='${sessionId}']))`).first();
  const otherArgs = await other.locator(".sidebar-session").getAttribute("data-args");
  await other.hover();
  await other.locator(".sidebar-delete").click();
  assert.equal(await page.locator("#overlay:not([hidden])").count(), 0, "Deleting opens no menu or dialog");
  await until(() => page.locator("#sidebar-projects .sidebar-item").count().then(count => count === before - 1), "the deleted conversation leaves the list");
  await page.locator("body").focus();
  await page.keyboard.press("Control+z");
  await until(() => page.locator("#sidebar-projects .sidebar-item").count().then(count => count === before), "undo brings the conversation back");
  assert.equal((await f.client.listSessions()).length, kept, "An undone delete never reaches the daemon");
  // The keyboard reaches the same delete: Delete on the focused row.
  const row = page.locator(`#sidebar-projects .sidebar-session[data-args='${otherArgs}']`);
  await row.focus();
  // Pin and Archive ease in, so give their transition a moment.
  await until(() => row.locator("xpath=..").locator(".sidebar-row-actions").evaluate(actions => getComputedStyle(actions).opacity === "1").then(shown => shown || Promise.reject(new Error("actions hidden"))), "Pin and Archive show when the keyboard is on the row");
  await page.keyboard.press("Delete");
  await until(() => page.locator("#sidebar-projects .sidebar-item").count().then(count => count === before - 1), "Delete on a row removes it");
  await until(async () => (await f.client.listSessions()).length === kept - 1, "the daemon archived it");
  assert(await page.locator("#sidebar-projects .sidebar-item").count() <= 6, "The sidebar lists at most six conversations");
  await capture("02-completed");
  // Group and sort unfolds under a heading; Archived opens All chats, where
  // Restore brings the chat back.
  const archivedId = JSON.parse(otherArgs ?? "{}").id as string;
  await page.locator(".sidebar-project.active .sidebar-project-header").hover();
  await page.locator(".sidebar-project.active .sidebar-view-button").click();
  await until(() => page.locator(".sidebar-view-line").isVisible(), "Group and sort unfolds under the heading");
  await until(() => page.locator(".sidebar-view-count").innerText().then(text => /^\d+ ›$/.test(text)), "Archived chats says how many");
  assert.equal(await page.locator("#overlay:not([hidden])").count(), 0, "Group and sort is no menu");
  await capture("02-group-sort");
  await page.locator(".sidebar-view-opt", { hasText: "Date" }).click();
  await until(() => page.locator('.sidebar-group-block[data-group="d:Today"] .sidebar-session').first().isVisible(), "by date, today's chats sit under Today");
  assert(await page.locator('.sidebar-group-block[data-group="d:Today"] .sidebar-session-age', { hasText: basename(f.workspace) }).count() > 0, "by date, each row names where it lives");
  await capture("02-by-date");
  await page.locator(".sidebar-view-opt", { hasText: "Project" }).click();
  await until(() => page.locator(".sidebar-project.active .sidebar-view-line").isVisible(), "back by project, the line stays under the first heading");
  await page.locator(".sidebar-view-archived").click();
  await until(() => page.locator("#page .cp-row").first().isVisible(), "Archived opens All chats");
  assert.equal(await page.locator("#workspace-title").innerText(), "All chats");
  assert(!await page.locator("#input-area").isVisible(), "All chats has no composer");
  await capture("02-all-chats");
  await page.locator(`#page .cp-restore[data-args*='${archivedId}']`).click();
  await until(async () => (await f.client.listSessions()).length === kept, "Restore brings the chat back to the daemon's list");
  await until(() => page.locator(`#sidebar-projects .sidebar-session[data-args*='${archivedId}']`).isVisible(), "the restored chat is back in the sidebar");
  await page.locator("body").focus();
  await page.keyboard.press("Escape");
  await until(() => page.locator("#page").isHidden(), "Esc leaves All chats");
  await page.locator(".sidebar-project.active .sidebar-view-button").click();
  // A pinned chat leads the list, above its project.
  const pinRow = page.locator(`:is(#sidebar-sessions, #sidebar-chats) .sidebar-item:has(.sidebar-session[data-args*='${archivedId}'])`);
  await pinRow.hover();
  await pinRow.locator(".sidebar-pin").click();
  await until(() => page.locator(`#sidebar-pinned .sidebar-session[data-args*='${archivedId}']`).isVisible(), "Pin moves the chat to Pinned");
  assert(await f.client.getSessionState(archivedId).then(state => Boolean(state.session.pinnedAt)), "the daemon keeps the pin");
  await capture("02-pinned");
  const pinnedRow = page.locator(`#sidebar-pinned .sidebar-item:has(.sidebar-session[data-args*='${archivedId}'])`);
  await pinnedRow.hover();
  await pinnedRow.locator(".sidebar-pin").click();
  await until(() => page.locator("#sidebar-pinned").isHidden(), "Unpin puts it back with its project");
  // The foot: who you are, the theme switch, Settings.
  assert((await page.locator("#sidebar-you").innerText()).length > 0, "the foot names you");
  const themeBefore = await evaluate<string>("return document.documentElement.dataset.theme;");
  await page.locator("#sidebar-theme").click();
  await until(() => evaluate<string>("return document.documentElement.dataset.theme;").then(theme => theme !== themeBefore), "the sun switches the theme");
  await capture("02-light");
  await page.locator("#sidebar-theme").click();
  await until(() => evaluate<string>("return document.documentElement.dataset.theme;").then(theme => theme === themeBefore), "the moon switches it back");
  // Scheduled: a routine is one sentence, when and then what.
  await page.locator('.sidebar-nav [data-action="page-open"]', { hasText: "Scheduled" }).click();
  await until(() => page.locator('#page[data-kind="scheduled"] #routine-new input').isVisible(), "Scheduled opens in place of the chat");
  assert.equal(await page.locator("#workspace-title").innerText(), "Scheduled");
  await page.locator("#routine-new input").fill("list the PRs");
  await page.locator("#routine-new input").press("Enter");
  await until(() => page.locator("#page .sp-error").isVisible(), "a routine without a time says how to write one");
  await page.locator("#routine-new input").fill("Every weekday at 8:30, summarize what changed overnight");
  await page.locator("#routine-new input").press("Enter");
  await until(() => page.locator("#page .sp-row", { hasText: "Summarize what changed overnight" }).isVisible(), "the new routine joins the list");
  assert((await page.locator("#page .sp-row", { hasText: "Summarize what changed overnight" }).innerText()).includes("Weekdays · 8:30"), "the routine says when it runs");
  assert.equal((await f.client.routines()).routines.length, 1, "the daemon keeps the routine");
  await capture("02-scheduled");
  const routineRow = page.locator("#page .sp-row", { hasText: "Summarize what changed overnight" });
  await routineRow.locator(".sp-switch").click();
  await until(() => routineRow.locator(".sp-switch").innerText().then(text => text === "Off"), "a routine switches off on its row");
  await routineRow.hover();
  await routineRow.locator(".sp-remove").click();
  await until(async () => (await f.client.routines()).routines.length === 0, "Delete removes the routine");
  await page.locator('.sidebar-nav [data-action="page-open"]', { hasText: "Scheduled" }).click();
  await until(() => page.locator("#page").isHidden(), "Scheduled folds away from its row");
  // Customize: the project's instructions, commands and workflows, edited in place.
  await page.locator('.sidebar-foot [data-action="page-open"][data-args*="customize"]').click();
  await until(() => page.locator('#page[data-kind="customize"] .cz-row').first().isVisible(), "Customize opens in place of the chat");
  const instructionsPath = join(f.workspace, "DEMESNE.md");
  const hadInstructions = existsSync(instructionsPath) ? readFileSync(instructionsPath, "utf8") : null;
  await page.locator(`#page .cz-edit-button[data-args*='DEMESNE.md'], #page .cz-edit-button[data-args*='AGENTS.md']`).first().click();
  await until(() => page.locator("#page .cz-edit textarea").isVisible(), "Edit unfolds the instructions under their row");
  const instructionsFile = await page.locator("#page .cz-edit").getAttribute("data-path");
  const instructionsBefore = await page.locator("#page .cz-edit textarea").inputValue();
  await page.locator("#page .cz-edit textarea").fill(`${instructionsBefore}\nKeep replies short.\n`);
  await page.locator("#page .cz-edit textarea").press("Control+Enter");
  await until(() => page.locator("#page .cz-edit").count().then(count => count === 0), "Ctrl+Enter saves and folds the file");
  assert(readFileSync(instructionsFile!, "utf8").includes("Keep replies short."), "the instructions file is written in place");
  await page.locator('#page .cz-new[data-kind="command"] input').fill("ship-it");
  await page.locator('#page .cz-new[data-kind="command"] input').press("Enter");
  await until(() => page.locator("#page .cz-edit textarea").isVisible(), "a new command opens for its words");
  await capture("02-customize");
  await page.locator("#page .cz-save").click();
  await until(() => page.locator("#page .cz-row", { hasText: "/ship-it" }).isVisible(), "the new command is listed");
  await page.locator("#page .cz-row", { hasText: "/ship-it" }).locator('[data-action="cz-run"]').click();
  await until(() => page.locator("textarea").first().inputValue().then(value => value.startsWith("/ship-it")), "Run puts the command in the composer");
  assert(await page.locator("#page").isHidden(), "Run leaves Customize");
  await page.locator("textarea").first().fill("");
  rmSync(join(f.workspace, ".demesne", "commands", "ship-it.md"));
  if (hadInstructions === null) rmSync(instructionsFile!); else writeFileSync(instructionsFile!, hadInstructions);
  // Settings is a page: the sidebar becomes its list, each row has its own control.
  await page.locator(".sidebar-settings").click();
  await page.locator('#page[data-kind="settings"]').waitFor();
  // It opens on the Overview: one sentence, six tiles, and what's worth a look (pass 116 A).
  await page.locator("#settings-nav .st-nav.on").filter({ hasText: "Overview" }).waitFor();
  assert(await page.locator("#sidebar-projects").isHidden(), "the sidebar holds Settings' list instead of the chats");
  assert.equal(await page.locator("#workspace-title").innerText(), "Settings", "the title bar says Settings");
  assert.equal(await page.locator("#settings-nav .st-nav").count(), 14, "fourteen sections in four categories");
  await page.locator("#page .ov-say").filter({ hasText: "Answers come from" }).waitFor();
  assert.equal(await page.locator("#page .ov-tile").count(), 6, "six tiles");
  await capture("02-settings-overview");
  await page.locator("#page .ov-tile").filter({ hasText: "Permissions" }).click();
  await page.locator("#settings-nav .st-nav.on").filter({ hasText: "Permissions" }).waitFor();
  await page.locator("#settings-nav .st-nav").filter({ hasText: "General" }).click();
  await page.locator("#settings-nav .st-nav.on").filter({ hasText: "General" }).waitFor();
  await capture("02-settings");
  assert(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#page .st-tx")].every(text => text.getBoundingClientRect().width >= 200)), "every settings row keeps its text readable");
  await page.locator("#page .st-row").filter({ hasText: "Open on" }).getByRole("button", { name: "Last chat" }).click();
  await until(() => page.evaluate("localStorage.getItem('demesne-open-on')").then(value => value === "last"), "Open on remembers Last chat");
  await page.locator("#page .st-row").filter({ hasText: "Open on" }).getByRole("button", { name: "Home" }).click();
  await until(() => page.evaluate("localStorage.getItem('demesne-open-on')").then(value => value === "home"), "Open on goes back to Home");
  // Notifications have their own page again (pass 207), with a banner; every control ends on one edge.
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Notifications" }).click();
  await page.getByRole("switch", { name: "A chat finishes" }).waitFor();
  await page.locator("#page .nt-banner").waitFor();
  const edges = await page.locator("#page .st-group .st-ctl").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().right)));
  assert(new Set(edges).size === 1, `every control on Notifications ends on one edge: ${[...new Set(edges)].join(", ")}`);
  assert(await page.locator("#status").isHidden(), "the chat's status bar stays off Settings");
  // Every kind starts on (#302), so the first click turns this one off.
  await page.getByRole("switch", { name: "A chat finishes" }).click();
  await until(() => page.evaluate("JSON.parse(localStorage.getItem('demesne-notify-kinds') || '{}').done").then(value => value === false), "A chat finishes turns off");
  await page.getByRole("switch", { name: "A chat finishes" }).click();
  await until(() => page.evaluate("JSON.parse(localStorage.getItem('demesne-notify-kinds') || '{}').done").then(value => value === true), "and on again");
  await page.getByRole("searchbox", { name: "Search settings" }).fill("palette");
  await until(() => page.locator("#page .st-tx b").allInnerTexts().then(titles => titles.includes("Theme") && !titles.includes("Open on")), "Settings search finds the theme row");
  assert.equal(await page.locator("#page .st-tx mark").first().innerText(), "palette", "the searched word is marked");
  await page.keyboard.press("Escape");
  await until(() => page.getByRole("searchbox", { name: "Search settings" }).inputValue().then(value => value === ""), "Esc clears the search");
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Appearance" }).click();
  // DEMESNE_GLASS=0 turns glass off on Linux and Windows; the Mac always has it (policy.ts desktopGlass).
  assert.equal(await page.locator("#page [data-glass]").count(), process.platform === "darwin" ? 1 : 0, "the Glass slider follows desktopGlass: always on the Mac, off with DEMESNE_GLASS=0 elsewhere");
  await page.locator("#page .ap-preview").waitFor();
  await page.locator("#page .ap-card.on").waitFor();
  await capture("02-themes");
  await page.locator(`#page .ap-card[data-args*='"demesne-light"']`).click();
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--ink").toUpperCase() === "#F6F8FA");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--ink").trim()), "rgb(242 242 242)", "The desktop wears its own light palette");
  assert(await page.locator('#page[data-kind="settings"]').isVisible(), "Settings stays open while the theme changes");
  await capture("02-light-settings");
  await page.locator("#page .settings-segments button").filter({ hasText: "Large" }).click();
  await until(() => page.locator("#page .settings-segments button.on").filter({ hasText: "Large" }).count().then(count => count === 1), "Text size goes to Large");
  await page.locator("#page .settings-segments button").filter({ hasText: "Default" }).click();
  await until(() => page.locator("#page .settings-segments button.on").filter({ hasText: "Default" }).count().then(count => count === 1), "Text size back to Default");
  await page.locator("#settings-nav .st-back").click();
  await until(() => page.locator("#page").isHidden(), "Back to chats closes Settings");
  assert(await page.locator("#sidebar-projects").isVisible(), "and the chats come back to the sidebar");
  await capture("02-light-conversation");
  await page.locator(".sidebar-settings").click();
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Appearance" }).click();
  await page.locator(`#page .ap-card[data-args*='"demesne"']`).click();
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--ink").toUpperCase() === "#08090D");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--ink").trim()), "rgb(22 22 23)", "The desktop wears its own dark palette");
  const accent = () => page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--acc").trim());
  const neutralAccent = await accent();
  await page.locator("#page .st-inks button[aria-label='Warm']").click();
  await until(() => page.evaluate(() => document.documentElement.dataset.ink === "warm"), "the Warm ink is worn");
  assert.notEqual(await accent(), neutralAccent, "the accent follows the ink");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--ink").trim()), "rgb(30 24 19)", "the warm ink tints the panel");
  await capture("02-ink-warm");
  await page.locator("#page .st-inks button[aria-label='Neutral']").click();
  await until(() => page.evaluate(() => document.documentElement.dataset.ink === undefined), "back to the Neutral ink");
  // The rows backed by config.toml and the daemon.
  // A config with many "Always" rules, some of them very long one-off
  // commands (Mike had 61, the longest 682 characters), stays short and tidy.
  // Written before the Drive step, whose save reads config.toml again.
  const configPath = join(f.home, ".demesne/config.toml");
  const manyRules = [
    ...Array.from({ length: 15 }, (_, i) => `run_command:zzgit log -${i}`),
    ...Array.from({ length: 12 }, (_, i) => `run_command:zzbun test zz${i}`),
    ...Array.from({ length: 30 }, (_, i) => `run_command:zzgrep -rn zz${i} ${"apps/cli/src/workbench/controller.ts ".repeat(i === 0 ? 18 : 2).trim()}`),
    "run_command:zzpwd", "run_command:zzdate", `run_command:zzawk NR==FNR{next}1 /dev/null ${"apps/cli/src/workbench/controller.ts ".repeat(6).trim()}`, "run_command:zzdiff -u a b",
    "edit_file:zz/apps/desktop", "edit_file:zz/.github/workflows", "delete_path:zz/donkeys.py",
  ];
  writeFileSync(configPath, `${readFileSync(configPath, "utf8")}\n[permissions]\nallow = [${manyRules.map((rule) => JSON.stringify(rule)).join(", ")}]\n`);
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Drive" }).click();
  const tokens = page.getByRole("textbox", { name: "Tokens" });
  await tokens.waitFor();
  await tokens.fill("400k");
  await tokens.press("Enter");
  await until(() => tokens.inputValue().then(value => value === "400,000"), "a typed Drive limit is saved");
  assert.match(readFileSync(join(f.home, ".demesne/config.toml"), "utf8"), /max_tokens = 400000/, "Drive's token limit lands in config.toml");
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Permissions" }).click();
  await until(() => page.locator("#page .pm-mode").count().then(count => count === 4), "the permissions page is open");
  assert.equal(await page.locator("#page .pm-folder").count(), 0, "trusted folders aren't managed in Settings");
  assert.equal(await page.locator("#page .pm-mode").count(), 4, "the four modes are cards");
  await until(() => page.locator("#page .pm-group").count().then(count => count === 5), "64 rules sit in groups by program, one-offs in other");
  const chipBoxes = await page.locator("#page .pm-chips .pm-chip").evaluateAll((chips) => chips.map((chip) => { const box = chip.getBoundingClientRect(), code = chip.querySelector("code")!; return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, height: box.height, spills: code.scrollHeight > code.clientHeight + 1 }; }));
  assert(chipBoxes.every((box) => box.height <= 28 && !box.spills), "every rule chip is one line");
  assert(chipBoxes.every((a, i) => chipBoxes.every((b, j) => i === j || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5)), "rule chips never overlap");
  const rulesHeight = await page.locator("#page .pm-chips").evaluate((node) => node.getBoundingClientRect().height);
  assert(rulesHeight < 100, `the rules take a couple of lines, not a wall: ${rulesHeight}px`);
  await capture("02-permissions");
  await page.locator("#page .pm-group").filter({ hasText: "zzgrep" }).click();
  await until(() => page.locator("#page .pm-rule").count().then(count => count === 30), "a group unfolds its rules");
  const rowHeights = await page.locator("#page .pm-rule").evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  assert(rowHeights.every((height) => height <= 33), "each unfolded rule is one line, the full text on hover");
  await capture("02-permissions-rules");
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Usage" }).click();
  await page.locator("#page .st-head").filter({ hasText: "Turns by model" }).waitFor();
  await capture("02-usage");
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Keyboard shortcuts" }).click();
  assert(await page.locator("#page .st-keys").count() > 10, "the shortcuts are listed");
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Accounts" }).click();
  await page.locator("#page .st-row").filter({ hasText: "Provider setup" }).waitFor();
  await capture("02-providers");
  await page.locator("#page .st-row").filter({ hasText: "Provider setup" }).getByRole("button", { name: "Open" }).click();
  await page.locator("#setup:not([hidden])").waitFor();
  await capture("02-setup");
  await page.keyboard.press("Escape");
  await page.locator("#setup").waitFor({ state: "hidden" });
  if (await page.locator("#page").isVisible()) await page.keyboard.press("Escape");
  // The picker lists four models, numbered, with the rest one step away.
  await page.locator("#composer-model").click();
  await page.locator("#overlay .mp-row").first().waitFor();
  assert(await page.locator("#overlay .mp-key", { hasText: /^[2-4]$/ }).count() === 3, "the short list numbers the other three models");
  assert(await page.getByRole("textbox", { name: "Filter models" }).isVisible(), "the search sits on top, in sight");
  assert.equal(await evaluate<string>("return document.activeElement?.id;"), "chooser-filter", "the search has the keyboard");
  assert.equal(await page.locator("#overlay .mp").count(), 1, "the picker is one panel");
  // Thinking is one smooth groove inside the panel, not a row of dots.
  const panel = (await page.locator("#overlay .mp").boundingBox())!;
  const groove = page.getByRole("slider", { name: "Thinking" });
  assert.equal(await groove.getAttribute("aria-valuemax"), "5", "the groove spans the model's six levels");
  assert.equal(await page.locator("#overlay .mp-stop").count(), 0, "no dots");
  const g = (await groove.boundingBox())!;
  assert(g.x >= panel.x && g.x + g.width <= panel.x + panel.width, "the groove sits inside the panel");
  assert.equal(await page.locator("#overlay .mp-level").innerText(), "Medium", "a model that offers levels starts on Medium");
  // Dragging it fills smoothly and settles on the nearest level when let go.
  await page.mouse.move(g.x + 4, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width * 0.55, g.y + g.height / 2, { steps: 6 });
  const mid = await evaluate<number>("return document.querySelector('#overlay .mp-fill')?.getBoundingClientRect().width ?? 0;");
  assert(Math.abs(mid - g.width * 0.55) < 4, "the fill follows the pointer while dragging");
  assert.equal(await page.locator("#overlay .mp-level").innerText(), "High", "the word follows the fill to the nearest level (6 levels, 55% → High)");
  await page.mouse.move(g.x + g.width - 2, g.y + g.height / 2, { steps: 4 });
  assert.equal(await page.locator("#overlay .mp-level").innerText(), "Ultra", "the far end is the top level");
  // Letting go keeps the picker open, and the model in use takes the level.
  smokeProcessor!.setModel = () => {};
  await page.mouse.up();
  await Bun.sleep(300);
  assert(await page.locator("#overlay").isVisible(), "the picker stays open after the slider settles");
  assert.equal(await page.locator("#overlay .mp-level").innerText(), "Ultra");
  await page.keyboard.press("Escape");
  await page.locator("#composer-model").click();
  await until(() => page.locator("#overlay .mp-level").innerText().then(text => text === "Ultra"), "the level was applied to the model in use");
  const near = (await groove.boundingBox())!;
  await page.mouse.click(near.x + 3, near.y + near.height / 2);
  await until(() => page.locator("#overlay .mp-level").innerText().then(text => text === "Low"), "a click on the groove sets a level too");
  assert(await page.locator("#overlay").isVisible(), "and the picker stays open");
  delete smokeProcessor!.setModel;
  await capture("02-models");
  // Pointing at a model without thinking: the line says None, the panel keeps its height.
  const panelHeight = () => evaluate<number>("return document.querySelector('#overlay .mp')?.offsetHeight ?? 0;");
  const height = await panelHeight();
  await page.locator("#overlay .mp-row", { hasText: "Desktop Small" }).hover();
  await until(() => page.locator("#overlay .mp-level").innerText().then(text => text === "None"), "Thinking follows the row you point at");
  assert.equal(await panelHeight(), height, "the panel keeps its height");
  // Resting on a model opens its card beside the panel, and it follows the pointer.
  await until(() => page.locator("#model-card.show").isVisible(), "resting on a model opens its card");
  const card = (await page.locator("#model-card").boundingBox())!, box = (await page.locator("#overlay .mp").boundingBox())!;
  assert(card.x >= box.x + box.width || card.x + card.width <= box.x, "the card sits beside the picker, not over it");
  assert((await page.locator("#model-card").innerText()).includes("Desktop Small"), "the card names the model you rest on");
  await page.locator("#overlay .mp-row").first().hover();
  await until(() => page.locator("#model-card").innerText().then(text => !text.includes("Desktop Small")), "the open card follows to the next row at once");
  await capture("02-models-card");
  await page.locator("#overlay .mp-search").hover();
  await until(() => page.locator("#model-card.show").count().then(count => count === 0), "off the rows the card closes");
  await page.locator("#overlay .mp-row", { hasText: "More models" }).click();
  await until(() => page.locator("#overlay .mp-row", { hasText: "Far Away Large" }).isVisible(), "More models unfolds in the same panel");
  assert.equal(await page.locator("#overlay .mp-group", { hasText: "other" }).count(), 1, "the rest come by provider");
  await capture("02-models-more");
  await page.getByRole("textbox", { name: "Filter models" }).fill("far");
  await until(() => page.locator("#overlay .mp-row").count().then(count => count === 2), "a search lists only its matches");
  assert.equal(await page.locator("#overlay .mp-row b").first().innerText(), "Far", "the match is marked");
  await page.keyboard.press("Escape");
  await page.locator("textarea").fill("/");
  await page.locator("#completion .cm-row").first().waitFor();
  assert.equal(await page.locator("#completion .cm-row .cm-name").first().innerText(), "new", "commands are listed without the slash");
  assert.equal(await page.locator("#completion .cm-row .cm-ico").count(), await page.locator("#completion .cm-row").count(), "every command has an icon");
  assert.equal(await page.locator("#completion .menu-footer").count(), 0, "no footer of key hints");
  const groups = await page.locator("#completion .cm-group").allInnerTexts();
  assert.deepEqual(groups.slice(0, 6), ["Chat", "The last turn", "Get work done", "Model", "Look", "Demesne"], `commands sit in six groups by what they act on: ${groups.join(", ")}`);
  await capture("02-commands");
  await page.locator("textarea").fill("/comp");
  await until(() => page.locator("#completion .cm-row").count().then(count => count === 1), "typing narrows the list");
  await page.keyboard.press("Tab");
  await until(() => page.locator("textarea").inputValue().then(text => text.startsWith("/compact")), "choosing a row writes the command with its slash");
  await page.locator("textarea").fill("");


  // The receipt opens the turn's steps; the edit's row unfolds its diff in place.
  await click("toggle-steps", { id: completedSession.turns.find(turn => turn.content === prompt)!.id });
  await click("step");
  await until(() => evaluate<boolean>("return !!document.querySelector('.file-edit')?.innerText.includes('after');"), "the edit's row unfolds its diff in place");
  await capture("03-changes");
  // "N files changed" unfolds the turn's diffs under the answer; a note on a
  // line waits in the composer for the next message.
  const editTurn = completedSession.turns.find(turn => turn.content === prompt)!.id;
  await page.locator(`#turn-${editTurn} .receipt-files`).click();
  await until(() => evaluate<boolean>(`return !!document.querySelector('#turn-${editTurn} .turn-review')?.innerText.includes("greeting = 'after'");`), "the turn's diff unfolds under the receipt");
  await page.locator(`#turn-${editTurn} .rv-l.ad`).first().click();
  await page.locator("#rv-note-input").fill("Say hello instead");
  await page.locator("#rv-note-input").press("Enter");
  await page.locator(`#turn-${editTurn} .rv-note`).filter({ hasText: "Say hello instead" }).waitFor();
  await page.locator("#mention-chips .notes-chip").filter({ hasText: "1 note on the changes" }).waitFor();
  await capture("03-review");
  await page.locator("#mention-chips .notes-chip").click();
  await until(() => page.locator(`#turn-${editTurn} .rv-note`).count().then(count => count === 0), "dropping the notes clears them from the diff");
  await page.locator(`#turn-${editTurn} .receipt-files`).click();
  await until(() => page.locator(`#turn-${editTurn} .turn-review`).count().then(count => count === 0), "the review folds away again");
  // Rewind: a finished step can become "now" again. Back to just after the
  // edit, the check and the answer fold into one line; Redo returns them.
  const editLine = page.locator(`#turn-${editTurn} .step-line`).first();
  await editLine.hover();
  await editLine.locator(".step-rewind").click();
  const rewound = page.locator(`#turn-${editTurn} .rewind-line`);
  await until(() => rewound.innerText().then(text => text.includes("Rewound") && text.includes("1 step and the answer undone") && text.includes("1 command ran")), "rewinding to a step folds what came after");
  assert.equal(await page.locator(`#turn-${editTurn} .answer`).count(), 0, "the answer is folded away");
  assert.equal(readFileSync(join(f.workspace, "hello.ts"), "utf8"), "export const greeting = 'after';\n", "the edit itself stays");
  await capture("03-rewound-step");
  await rewound.locator(".rw-redo").click();
  await until(() => page.locator(`#turn-${editTurn} .answer`).count().then(count => count === 1), "Redo brings the answer back");
  // From the message: back to before it was sent, the edit put back too.
  await page.locator(`#turn-${editTurn} .request`).hover();
  await page.locator(`#turn-${editTurn} .request [data-action="rewind"]`).click();
  await until(() => page.locator(`#turn-${editTurn} .rewind-line`).innerText().then(text => text.includes("hello.ts put back")), "rewinding to a message folds the whole turn");
  assert.equal(readFileSync(join(f.workspace, "hello.ts"), "utf8"), "export const greeting = 'before';\n", "the file is back as it was");
  await capture("03-rewound-message");
  await page.locator(`#turn-${editTurn} .rw-redo`).click();
  await until(() => page.locator(`#turn-${editTurn} .request`).count().then(count => count === 1), "Redo brings the turn back");
  assert.equal(readFileSync(join(f.workspace, "hello.ts"), "utf8"), "export const greeting = 'after';\n", "Redo puts the edit back");
  // Sub-agents at work (pass 183 A): an agent is one crew line with its
  // face (the d. on your own model, no light bulb), "Agent found it" and its
  // steps; it opens to a line for the agent with the first line of what it
  // found, and that line opens the agent's own steps. No trace box, and
  // nothing the agent thought.
  await type(agentPrompt);
  await textIncludes(agentDone);
  await page.locator(".receipt-steps", { hasText: "1 step" }).last().click();
  const agentStep = page.locator(".steps .crew-row").last();
  await until(() => agentStep.innerText().then(text => text.includes("Agent found it") && /1 step/.test(text)), "the agent's line says it found it, with its step count");
  assert.equal(await agentStep.locator(".ask-d").count(), 1, "an agent on your own model wears the d.");
  assert.equal(await page.locator(".steps details.thinking").count(), 0, "no trace box under the agent");
  assert.equal(await page.locator(".steps .agent-steps").count(), 0, "the agent's guide waits folded");
  await agentStep.click();
  const agentLine = page.locator(".steps .crew-line", { hasText: agentTask }).last();
  await agentLine.waitFor();
  assert((await page.locator(".steps .crew-said").last().innerText()).includes(agentFound), "its line says what it found");
  await agentLine.click();
  await until(() => page.locator(".steps .agent-steps .tool-row.quiet .target").last().innerText().then(text => text === "hello.ts"), "the agent's own read unfolds as a quiet line");
  assert((await page.locator(".steps .agent-found").last().innerText()).includes(`Found · ${agentFound}`), "the guide ends in what the agent found");
  assert(!(await page.locator("#stage").innerText()).includes(agentThought), "the agent's thinking never reaches the window");
  await capture("02-agent-step");
  await page.locator(".steps .crew-line", { hasText: agentTask }).last().click();
  await until(() => page.locator(".steps .agent-steps").count().then(count => count === 0), "a second click folds the agent's guide");
  // The mode word under the composer: Alt+M steps Ask → Accept edits → Plan → Auto → Orchestrate → Ask.
  await page.locator("textarea").focus();
  for (const [word, policy] of [["Accept edits", { acceptEdits: true, autoApprove: false }], ["Plan", { acceptEdits: false, autoApprove: false }],
    ["Auto", { acceptEdits: false, autoApprove: true }], ["Orchestrate", { acceptEdits: false, autoApprove: false, orchestrate: true }], ["Ask", { acceptEdits: false, autoApprove: false }]] as const) {
    await page.keyboard.press("Alt+KeyM");
    await until(() => page.locator("#composer-mode .mode-opt.on").innerText().then(text => text === word), `mode word ${word}`);
    await until(async () => {
      const session = (await f.client.getSessionState(sessionId)).session;
      return session.acceptEdits === policy.acceptEdits && session.autoApprove === policy.autoApprove && (session.orchestrate === true) === ("orchestrate" in policy);
    }, `daemon policy for ${word}`);
    if (word === "Plan") {
      assert(await page.locator("#composer-mode.open").isVisible(), "the mode word opens into the five modes");
      // The words widen in over 240ms, so wait for them rather than sample mid-way.
      await until(() => page.locator("#composer-mode .mode-opt:visible").count().then(count => count === 5), "all five modes are in the bar of a project chat");
      await capture("03-mode-plan");
    }
  }
  assert(await page.evaluate(() => document.activeElement?.tagName === "TEXTAREA"), "Alt+M keeps focus in the composer");
  // + attaches images: a thumbnail sits in the box above the text, × drops it.
  const shot = join(f.workspace, "..", "shot.png");
  writeFileSync(shot, await sharp({ create: { width: 320, height: 200, channels: 3, background: "#3d5a80" } }).png().toBuffer());
  await page.locator("#attach-input").setInputFiles(shot);
  await page.locator("#attach-row .att img").waitFor();
  await page.locator("textarea").fill("Make the header match this");
  await capture("03-attach");
  await page.locator("#attach-row .att").hover();
  await page.locator("#attach-row .att-x").click();
  await until(() => page.locator("#attach-row .att").count().then(count => count === 0), "removing the image empties the row");
  // A big screenshot (noise, ~18 MB as PNG) fits and attaches; the window's request limit used to refuse anything over ~190 KB.
  const noise = new Uint8Array(3200 * 2000 * 3).map(() => Math.floor(Math.random() * 256));
  const bigShot = join(f.workspace, "..", "big-shot.png");
  writeFileSync(bigShot, await sharp(noise, { raw: { width: 3200, height: 2000, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer());
  await page.locator("#attach-input").setInputFiles(bigShot);
  await page.locator("#attach-row .att img").waitFor({ timeout: 20_000 });
  await page.locator("#attach-row .att").hover();
  await page.locator("#attach-row .att-x").click();
  await until(() => page.locator("#attach-row .att").count().then(count => count === 0), "removing the big image empties the row");
  await page.locator("textarea").fill("");
  await desktop!.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(900, 680));
  await until(() => page.evaluate(() => window.innerWidth <= 900), "narrow desktop size");
  assert(await page.locator("textarea").isVisible(), "Composer remains available at minimum window size");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Workspace does not overflow horizontally");
  await capture("03-narrow-review");
  await desktop!.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1180, 820));
  const removedHeaderControls = page.locator('#desktop-toolbar :is([data-action="new-session"], #drive-pill, .header-more)');
  assert.equal(await removedHeaderControls.count(), 0, "no duplicate new-chat, Drive or conversation menu controls");
  for (let i = 0; i < 3; i++) {
    const text = `Compaction fixture ${i}`;
    await type(text);
    await until(() => page.locator("#conversation").innerText().then(body => body.includes(text)), "the window shows the sent message");
    await until(async () => {
      const turn = (await f.client.getSessionState(sessionId)).session.turns.at(-1);
      if (turn?.content === text && turn.status === "completed") return true;
      throw new Error(`last turn: ${JSON.stringify({ content: turn?.content, status: turn?.status })}`);
    }, "history ready for compaction");
  }
  await type("/compact");
  const compacted = await until(async () => (await f.client.getSessionState(sessionId)).checkpoint, "the chat compacts");
  assert(compacted.afterTokens < compacted.beforeTokens);
  const percentage = Math.round(compacted.afterTokens / 262144 * 100);
  // The cards on the right show only what this chat uses (pass 86 A) and
  // step back (pass 169 A): its own edit brings a dim Changes line with a
  // pink dot; the environment card leads in a project chat (pass 173 A),
  // and Context waits until half full, so the composer's ring stays.
  const changesCard = page.locator("#cards [data-card=changes]");
  await until(() => changesCard.locator(".card-head").innerText().then(text => text.includes("1 file changed") && text.includes("+1") && text.includes("−1")), "the Changes line says what this chat changed");
  assert.equal(await changesCard.locator(".card-need").count(), 1, "uncommitted changes carry the pink dot");
  assert.equal(await changesCard.locator(".card-body").isVisible(), false, "a line keeps its details until you hover it");
  await changesCard.hover();
  await until(() => changesCard.locator(".card-body").innerText().then(text => text.includes("Commit & PR")), "hover unfolds the line with Commit & PR");
  assert.equal(await page.locator("#cards [data-card=environment]").count(), 0, "there is no Environment card");
  const where = page.locator("#cards [data-card=where]");
  assert.equal(await page.locator("#cards > .card").first().getAttribute("data-card"), "where", "the environment card is first");
  assert.equal(await where.locator(".wh-tile").count(), 0, "no monogram tile: it doesn't greet you");
  assert.match(await where.locator(".card-head").innerText(), /This computer[\s\S]*master[\s\S]*uncommitted/, "where it runs and the branch with what's uncommitted");
  assert.equal(await where.locator(".env-dot.on").count(), 1, "the daemon is a quiet dot while it's fine");
  assert.equal(await where.locator(".env-start").count(), 0, "Start shows only when the daemon is off");
  await capture("02-where");
  assert.equal(await page.locator(".header-cards").count(), 0, "the top bar has no cards switch");
  if (percentage < 50) assert.equal(await page.locator("#cards [data-card=context]").count(), 0, "Context waits until the chat is half full");
  const cardInsets = await page.locator("#cards").evaluate((cards) => {
    const panel = cards.getBoundingClientRect();
    const first = cards.querySelector(":scope > .card")!.getBoundingClientRect();
    return { top: first.top - panel.top, right: panel.right - first.right };
  });
  assert.equal(cardInsets.top, cardInsets.right, "the cards have matching top and right insets");
  await capture("04-cards");
  await changesCard.locator(".card-head").click();
  await until(() => page.locator("#cards [data-card=changes].open").count().then(count => count === 1), "a click keeps a line open");
  await page.mouse.move(5, 5);
  assert.equal(await changesCard.locator(".card-body").isVisible(), true, "an opened line stays open without hover");
  await changesCard.locator(".card-head").click();
  await until(() => page.locator("#cards [data-card=changes].open").count().then(count => count === 0), "a second click closes it");
  await until(() => page.locator("#composer-context").innerText().then(text => text.trim() === `${percentage}%`), "the composer's context word updates");
  assert.equal(await page.locator("#composer-context .ring, #composer-limit").count(), 0, "no rings under the composer");
  // The word unfolds the context breakdown above it until Esc.
  await page.locator("#composer-context").click();
  await until(() => page.locator("#context-card").innerText().then(text => text.includes("Instructions") && text.includes("Your messages and replies") && text.includes("Tools") && text.includes(`${percentage}%`)), "context breakdown unfolds");
  if (percentage < 50) assert.equal(await page.locator("#context-card .context-compact").count(), 0, "Compact now waits until the context is half full");
  // Compaction's own notes are Demesne's to manage: the card says only what is in the chat.
  assert(!/\bKeep\b|Biggest in it|Turns ·/.test(await page.locator("#context-card").innerText()), "no Keep, Turns or Biggest in the context card");
  await capture("04-context");
  await page.keyboard.press("Escape");
  await page.locator("#context-card").waitFor({ state: "hidden" });
  await until(() => page.locator(".compaction-card").count().then(count => count === 1), "conversation summary visible");
  const firstTurnId = completedSession.turns[0]!.id;
  assert.equal(await page.locator(`#turn-${firstTurnId}`).count(), 0, "Older conversation is unmounted by default");
  assert.equal(await page.locator(`#turn-${compacted.firstRetainedTurnId}`).count(), 1, "Retained turns stay visible");
  await page.getByRole("button", { name: "Expand full history", exact: true }).click();
  assert.equal(await page.locator(`#turn-${firstTurnId}`).count(), 1, "Full history can be expanded");
  assert.equal(await page.locator("#conversation > article").first().getAttribute("id"), `turn-${firstTurnId}`, "Expansion restores chronological order");
  await page.getByRole("button", { name: "Collapse older conversation", exact: true }).click();
  assert.equal(await page.locator(`#turn-${firstTurnId}`).count(), 0);
  await capture("04-compacted");
  await close();
  assert.equal((await f.client.health()).model, "desktop-test", "Closing the app leaves the daemon alive");
  // No workspace/session args: private preferences restore the project. This
  // launch is on Hyprland, which blurs behind clear pixels: the window is glass.
  await open(false, false, { HYPRLAND_INSTANCE_SIGNATURE: "smoke", DEMESNE_GLASS: "" });
  assert(await page.evaluate(() => document.documentElement.classList.contains("glass")), "on Hyprland the shell is glass");
  // A real Mac keeps its own chrome whatever the environment says.
  if (process.platform !== "darwin") assert(!await page.evaluate(() => document.documentElement.classList.contains("mac-chrome")), "with the desktop's own window chrome");
  // (Xvfb has no compositor, so the window itself can't be checked for clear pixels here.)
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgba(0, 0, 0, 0)", "the page leaves clear pixels for Hyprland to blur");
  await page.locator(".sidebar-settings").click();
  await page.locator("#settings-nav .st-nav").filter({ hasText: "Appearance" }).click();
  await page.locator("#page [data-glass]").waitFor();
  await capture("05-hyprland-glass");
  await page.locator("#settings-nav .st-back").click();
  await until(() => page.locator("#page").isHidden(), "Back to chats closes Settings");
  // Launch lands on Home; the chat is one click away in the sidebar.
  await reopenChat(sessionId);
  await page.getByRole("button", { name: "Expand full history", exact: true }).waitFor();
  assert.equal(await page.locator(`#turn-${firstTurnId}`).count(), 0, "Reopening starts with compacted history collapsed");
  await page.getByRole("button", { name: "Expand full history", exact: true }).click();
  // The earlier turns mount above the view (off screen, so not drawn yet).
  await until(() => page.locator(`#turn-${firstTurnId}`).count().then(async n => n > 0 && Boolean((await page.locator("#conversation").textContent())?.includes(completed))), "Expanding mounts the earlier turns");
  await page.getByRole("button", { name: "Collapse older conversation", exact: true }).click();
  const preferences = JSON.parse(readFileSync(join(f.home, ".demesne/desktop-ui.json"), "utf8"));
  assert.equal(preferences.lastWorkspace, f.workspace);
  await capture("05-restored");
  assert.equal(await page.locator("#composer-context .cw-plan").count(), 0, "no plan in the word while the plan says nothing");
  await type(followUp);
  await textIncludes("The daemon is still working.");
  // Words arrive softly: the streaming answer's new words fade in, then settle at full.
  const fading = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#conversation .markdown .md-in")].map((span) => span.textContent ?? "").join(""));
  assert.ok(fading.includes("daemon is still working"), `streamed words fade in: ${fading}`);
  await page.waitForTimeout(500);
  // A word that finished fading drops its fade (#560), so none is left part-way.
  assert.ok(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#conversation .markdown .md-in")].every((span) => getComputedStyle(span).opacity === "1")), "faded words settle at full");
  await until(async () => (await f.client.getSessionState(sessionId)).session.turns.at(-1)?.status === "running", "daemon turn running");
  await close();
  release!();
  await until(async () => (await f.client.getSessionState(sessionId)).session.turns.at(-1)?.status === "completed", "daemon completes after window closes");
  smokeLimits = [{ provider: "test", plan: "plus", at: new Date().toISOString(),
    primary: { usedPercent: 78, windowMinutes: 300, resetsAt: new Date(Date.now() + 3_600_000).toISOString() },
    secondary: { usedPercent: 41, windowMinutes: 10080, resetsAt: null } }];
  await open();
  await reopenChat(sessionId);
  await textIncludes(afterClose);
  // It finished while the window was closed: the chat says so before that turn.
  const caughtUp = page.locator("#conversation .catch-up");
  await until(() => caughtUp.isVisible(), "a chat that worked while you were away says what happened since you looked");
  assert.match(await caughtUp.innerText(), /^Since you looked · it finished a turn/, "the line says what happened");
  // One word beside the model: the context, then the plan's fuller window, amber from 75%.
  const contextWord = page.locator("#composer-context"), planWord = contextWord.locator(".cw-plan");
  await planWord.waitFor();
  assert.equal((await planWord.textContent())?.trim(), "plan 78%", "the plan's fuller window shows in the composer's word");
  assert.match(await planWord.getAttribute("class") ?? "", /\bwarn\b/, "amber from 75%");
  assert.match(await contextWord.getAttribute("title") ?? "", /Test plan: 78% of your 5-hour limit/, "the word's title names the plan and its window");
  // Past half, the same card also sits in the right column (pass 177 C): one line like the others.
  const columnContext = page.locator("#cards [data-card=context]"), columnCard = columnContext.locator(".ctx-card");
  await until(() => columnContext.locator(".card-head").innerText().then(text => /context · plan 78%/.test(text)), "the plan past half puts a context line in the column");
  assert.equal(await page.locator("#cards > .card").nth(1).getAttribute("data-card"), "context", "the context line comes right after the environment");
  assert.equal(await columnCard.isVisible(), false, "the context line keeps its card folded like the others");
  await capture("06-context-folded");
  // With the card in the column, the word opens it there instead of a second copy.
  await contextWord.click();
  await until(() => page.locator("#cards [data-card=context].open.pointed").count().then(count => count === 1), "the word opens the card in the column");
  const cardText = (await columnCard.innerText()).replace(/\s+/g, " ");
  assert.match(cardText, /Test plan Plus 5-hour window 78% used · resets .+ This week 41% used Drive pauses its own runs at 90%/, `the plan's half of the card: ${cardText}`);
  assert(await page.locator("#context-card").isHidden(), "the card never shows twice");
  await capture("06-context-and-plan");
  assert.equal((await f.client.planLimits()).limits[0]?.primary?.usedPercent, 78, "the daemon serves the provider's numbers");
  await capture("06-plan-limit");
  await capture("06-work-survived-close");
  // Project groups expose their own chats and open the selected chat across
  // workspace boundaries, rather than restoring a different conversation.
  const openProject = page.getByRole("button", { name: "Open a project", exact: true });
  assert(await openProject.isVisible(), "opening a project is available above the project list");
  assert(await openProject.evaluate(button => Boolean(button.compareDocumentPosition(document.getElementById("sidebar-sessions")!) & Node.DOCUMENT_POSITION_FOLLOWING)), "the project picker precedes the project list");
  await desktop!.evaluate(({ dialog }) => {
    dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  });
  await openProject.click();
  await until(() => openProject.isEnabled(), "cancelling the project picker leaves navigation usable");
  assert.equal(await page.locator("#sidebar-sessions").getAttribute("data-workspace"), f.workspace, "cancelling keeps the current project");
  const secondProject = join(f.root, "sidebar-project");
  mkdirSync(secondProject);
  await f.client.createSession({ workspacePath: secondProject, trustWorkspace: true });
  await desktop!.evaluate(({ dialog }, workspace) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [workspace] });
  }, secondProject);
  await page.locator("textarea").focus();
  await page.keyboard.press("Control+o");
  await until(() => page.locator("#sidebar-sessions").getAttribute("data-workspace").then(path => path === secondProject), "sidebar opens another project");
  // Opening it switches chats; typing before the switch lands loses the text.
  await until(() => evaluate<boolean>("return window.demesneInspect?.().host.session !== arguments[0];", [sessionId]), "the window is on the new project's chat");
  await page.waitForTimeout(300);
  await type("A chat in the second project");
  await until(() => page.locator(".sidebar-project.active .sidebar-session").count().then(count => count === 1), "new chat is nested under its project");
  await page.locator(`.sidebar-project[data-project="${f.workspace}"] .sidebar-session[data-args*="${sessionId}"]`).click();
  await until(() => page.locator("#sidebar-sessions").getAttribute("data-workspace").then(path => path === f.workspace), "chat selection switches to its project");
  await until(() => page.locator(".sidebar-session[aria-current='page']").getAttribute("data-args").then(args => Boolean(args?.includes(sessionId))), "cross-project selection opens the exact chat");
  const secondary = page.locator(`.sidebar-project[data-project="${secondProject}"]`);
  await secondary.locator(".sidebar-project-name").click();
  assert(await secondary.locator(".sidebar-session").isVisible(), "other projects expand without switching workspace");
  assert.equal(await page.locator(`.sidebar-project[data-project="${f.workspace}"] .sidebar-project-name`).getAttribute("aria-expanded"), "true", "each project folds on its own");
  await page.locator(`.sidebar-project[data-project="${f.workspace}"] .sidebar-project-name`).click();
  assert(await page.locator(`.sidebar-project[data-project="${f.workspace}"] :is(.sidebar-project-state, .sidebar-agents, .sidebar-group-count)`).first().isVisible(), "a folded project shows its state on its line");
  await page.locator(`.sidebar-project[data-project="${f.workspace}"] .sidebar-project-name`).click();
  await page.getByRole("searchbox", { name: "Search chats and projects" }).fill("second project");
  assert.equal(await page.locator(".sidebar-project").count(), 1, "search keeps only projects with matching chats");
  assert(await secondary.locator(".sidebar-session").isVisible(), "search exposes matching chats in another project");
  await page.getByRole("searchbox", { name: "Search chats and projects" }).press("Escape");
  const projectOrder = () => page.locator(".sidebar-project").evaluateAll(groups => groups.map(group => (group as HTMLElement).dataset.project));
  const primary = page.locator(`.sidebar-project[data-project="${f.workspace}"]`);
  await secondary.locator(".sidebar-project-name").dragTo(primary.locator(".sidebar-project-header"), { targetPosition: { x: 80, y: 2 } });
  await until(async () => JSON.stringify(await projectOrder()) === JSON.stringify([secondProject, f.workspace]), "dragging reorders project groups");
  assert.equal(await page.locator("#sidebar-sessions").getAttribute("data-workspace"), f.workspace, "dragging does not open a project");
  assert.equal(await page.locator(".dragging, .drop-before, .drop-after").count(), 0, "drop clears drag feedback");
  await page.reload();
  await until(async () => JSON.stringify(await projectOrder()) === JSON.stringify([secondProject, f.workspace]), "manual order survives reload with the active project second");
  await secondary.locator(".sidebar-project-name").focus();
  await page.keyboard.press("Alt+ArrowDown");
  assert.deepEqual(await projectOrder(), [f.workspace, secondProject], "keyboard moves a project down");
  await page.keyboard.press("Alt+ArrowUp");
  assert.deepEqual(await projectOrder(), [secondProject, f.workspace], "keyboard moves a project up");
  // + on a project's line starts a chat there, switching projects.
  await secondary.locator(".sidebar-project-header").hover();
  await secondary.locator(".sidebar-project-new").click();
  await until(() => page.locator(".sidebar-project.active").getAttribute("data-project").then(path => path === secondProject), "opening the reordered project");
  await primary.locator(`.sidebar-session[data-args*="${sessionId}"]`).click();
  await until(() => page.locator(".sidebar-project.active").getAttribute("data-project").then(path => path === f.workspace), "switching back to the second project in manual order");
  assert.deepEqual(await projectOrder(), [secondProject, f.workspace], "switching projects preserves manual ordering");
  await page.locator("textarea").focus();
  await capture("07-project-groups");
  // Where you are (pass 201 A): the chat you're in is a filled row, and the other projects step back.
  const whereYouAre = await page.evaluate(() => {
    const row = document.querySelector<HTMLElement>("#desktop-sidebar .sidebar-session.selected");
    const other = document.querySelector<HTMLElement>("#sidebar-sessions .sidebar-project:not(:has(.sidebar-session.selected)) .sidebar-project-name");
    const mine = row?.closest(".sidebar-project")?.querySelector<HTMLElement>(".sidebar-project-name");
    return { fill: row ? getComputedStyle(row).backgroundColor : "", other: other ? getComputedStyle(other).color : "", mine: mine ? getComputedStyle(mine).color : "" };
  });
  assert(whereYouAre.fill && !/rgba?\(0, 0, 0, 0\)|transparent/.test(whereYouAre.fill), `the chat you're in is a filled row: ${whereYouAre.fill}`);
  if (whereYouAre.other && whereYouAre.mine) assert.notEqual(whereYouAre.other, whereYouAre.mine, "the other projects step back a shade");
  // A page over the chat (Foundry here) hands the chat back where you left it, not at its top.
  // Scrolled up the way a person does it (a wheel), so the chat stops following its end.
  const stageBox = (await page.locator("#stage").boundingBox())!;
  await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2);
  await page.evaluate(() => { const stage = document.getElementById("stage")!; stage.scrollTop = stage.scrollHeight; });
  await page.waitForTimeout(200);
  await page.mouse.wheel(0, -1200);
  await page.waitForTimeout(400);
  const midway = await page.evaluate(() => document.getElementById("stage")!.scrollTop);
  assert(midway > 100 && await page.evaluate(() => { const stage = document.getElementById("stage")!; return stage.scrollHeight - stage.clientHeight - stage.scrollTop > 200; }), `the chat is scrolled up somewhere in the middle: ${midway}`);
  const foundryRow = page.locator('.sidebar-nav [data-action="page-open"]', { hasText: "Foundry" });
  await foundryRow.click();
  await until(() => page.locator('#page[data-kind="foundry"]').isVisible(), "Foundry opens over the chat");
  await foundryRow.click();
  await until(() => page.locator("#page").isHidden(), "Foundry folds away");
  await page.waitForTimeout(150);
  const back = await page.evaluate(() => document.getElementById("stage")!.scrollTop);
  assert(Math.abs(back - midway) <= 4, `the chat comes back where you left it: ${back} vs ${midway}`);
  // Drive remains available on demand, including a briefing that contains only an error.
  const line = page.locator("#briefing"), driveSheet = page.locator("#drive-sheet");
  const openDrive = async () => { if (await driveSheet.isHidden()) await page.keyboard.press("Alt+j"); await driveSheet.waitFor(); };
  const pressAction = (action: string) => evaluate(`const b = document.createElement("button"); b.dataset.action = ${JSON.stringify(action)}; document.body.append(b); b.click(); b.remove();`);
  failSuggestions = true;
  await pressAction("next-refresh");
  await until(() => line.innerText().then(text => text.includes("Drive couldn't look for ideas")), "idea failures show on Drive's line");
  failSuggestions = false;
  await openDrive();
  await line.getByRole("button", { name: "look again", exact: true }).click();
  await until(() => driveSheet.isHidden(), "look again recovers, and the line goes quiet with nothing to offer");
  await page.locator("textarea").fill("/drive --bounded Verify the Drive controls");
  await page.locator("textarea").press("Enter");
  const control = (name: string) => page.locator('[data-action="drive-control"]').filter({ hasText: new RegExp(`^${name}$`, "i") }).first();
  await control("pause").waitFor();
  assert.equal(await removedHeaderControls.count(), 0, "Drive activity does not reinsert permanent toolbar controls");
  assert.equal(await line.locator(".bf-ring.work").count(), 1, "the requested briefing shows Drive working");
  assert.deepEqual(await projectOrder(), [secondProject, f.workspace], "Drive worktrees stay within their parent project");
  assert.equal(await page.locator(".sidebar-project.active").getAttribute("data-project"), f.workspace);
  await capture("08-drive-working");
  // The mission makes no chat in the sidebar; you write to it from Drive's line.
  await until(() => line.innerText().then(text => text.includes("Verify the Drive controls")), "Drive's line names the mission");
  assert.equal(await page.locator("#sidebar-sessions .sidebar-session", { hasText: "Drive mission:" }).count(), 0, "the mission's chat stays off the sidebar");
  const home = await page.locator("#workspace-title").innerText();
  // One line, one choice (pass 159 A): no fold, no notes or steps at the foot.
  assert(await page.evaluate(() => document.getElementById("briefing")!.getBoundingClientRect().height <= 96), "a working mission is three short rows at most at the sidebar's foot");
  assert.equal(await page.locator("#drive-reply .drive-told, #drive-reply .drive-mission, #drive-tell-form").count(), 0, "no notes, steps or Tell box at the foot");
  // Drive's own mark (pass 161 A): a ring in the lead, no cube and no empty box.
  assert.equal(await page.locator("#briefing .bf-lead.has-ring .bf-ring.work").count(), 1, "a working mission leads with Drive's ring");
  assert.equal(await page.locator("#briefing .cube-mark").count(), 0, "no cube on Drive's line");
  // You tell Drive from the composer.
  await page.locator("textarea").fill("/drive tell Keep the tests green");
  await page.locator("textarea").press("Enter");
  await until(async () => (await f.client.listSessions()).length > 0 && (await page.locator("textarea").inputValue()) === "", "the note is sent");
  await capture("08-drive-tell");
  // Drive has no permanent tab of its own.
  assert.equal(await page.locator(".header-drive").count(), 0, "no pinned Drive tab");
  // The sidebar toggle still lines up with the tab names.
  const levels = await page.evaluate(() => {
    const mid = (selector: string) => { const box = document.querySelector(selector)?.getBoundingClientRect(); return box && box.height ? box.top + box.height / 2 : null; };
    return { tab: mid("#workspace-tabs .bar-tab.on .bar-tab-name"), toggle: mid("#desktop-toggle-sidebar") };
  });
  for (const [name, y] of Object.entries(levels)) if (y !== null && levels.tab !== null) assert(Math.abs(y - levels.tab) <= 1.5, `the top bar is level: ${name} at ${y} vs tab names at ${levels.tab}`);
  // Its own chat opens as a tab; your chat's tab goes back.
  const chatTab = (name: string) => page.locator("#workspace-tabs .bar-tab[data-tab]", { hasText: name });
  await page.locator('#briefing [data-action="select-session"]', { hasText: "Watch" }).click();
  await until(() => page.locator("#workspace-title").innerText().then(text => text.startsWith("Drive mission")), "the mission's chat opens as a tab");
  assert.equal(await page.locator("#drive-turn").count(), 0, "Drive's mission is never a turn inside a chat");
  await capture("08-drive-chat");
  await chatTab(home).locator("[role=tab]").click();
  await until(() => page.locator("#workspace-title").innerText().then(text => text === home), "your chat's tab takes you back");
  // Closing the mission's tab doesn't bring back a Drive tab.
  await chatTab("Drive mission").hover();
  await chatTab("Drive mission").locator(".bar-tab-close").click();
  await until(() => chatTab("Drive mission").count().then(count => count === 0), "the mission's tab closes");
  assert.equal(await page.locator(".header-drive").count(), 0, "and no Drive tab takes its place");
  await openDrive();
  await control("pause").click();
  await control("resume").waitFor();
  await until(() => page.locator("#briefing .bf-ring.pause").count().then(count => count === 1), "a paused mission's ring holds still");
  // Drive never waits on you: its coder trying to publish is declined
  // without asking, and nothing lands in your chat.
  const missionId = (await f.client.listSessions()).find(session => session.title.startsWith("Drive mission:"))!.id;
  await f.client.submitTurn(missionId, { content: missionPushPrompt, permissionMode: "allow", fromDrive: true });
  await until(async () => (await f.client.getSessionState(missionId)).session.turns.at(-1)?.status === "completed", "the mission carries on past its publish step");
  assert.equal(await page.locator("#approval .approval-row").count(), 0, "Drive's publish step never asks you");
  assert.equal(await page.locator("#workspace-title").innerText(), home, "you stay in your chat");
  await control("resume").click();
  await control("pause").waitFor();
  await control("stop").click();
  await until(() => page.locator('[data-action="drive-control"]').filter({ hasText: /^pause$/i }).count().then(count => count === 0), "Stop ends the mission");
  await capture("09-drive-stopped");
  // Your chat gets Drive's report as a turn, and its model takes it in.
  await until(() => page.locator(".request.drive-report").innerText().then(text => text.includes("Drive stopped") && text.includes("Verify the Drive controls")), "the mission's report lands in the chat it started from");
  await until(() => page.locator(".response").last().innerText().then(text => text.includes("Noted: Drive stopped")), "your chat's model answers the report");
  assert(await page.locator('.request.drive-report [data-action="select-session"]').isVisible(), "the report links to the mission's chat");
  await capture("09-drive-report");
  // In the mission's chat, what Drive asked its coder is a quiet line on the
  // guide, not a bubble you seem to have typed; it unfolds to every word.
  await page.locator('.request.drive-report [data-action="select-session"]').click();
  const asked = page.locator(".drive-asked").first();
  await until(() => asked.innerText().then(text => text.startsWith("→") || text.includes("Drive asked the coder")), "Drive's request is a line on the guide");
  assert.equal(await page.locator(".request", { hasText: missionPushPrompt.slice(0, 30) }).count(), 0, "Drive's request is no bubble");
  await asked.locator(".ds-fold").click();
  await until(() => page.locator(".drive-asked + .ds-said").innerText().then(text => text.trim() === missionPushPrompt.trim()), "the line unfolds to the whole request");
  await capture("09-drive-asked");
  await chatTab(home).locator("[role=tab]").click();
  await until(() => page.locator("#workspace-title").innerText().then(text => text === home), "back in your chat");
  // The finished mission left a worktree without changes; its review card
  // opens from Drive's line and discards it.
  offerIdeas = true;
  await page.locator(".sidebar-review:visible, .sidebar-project-review:visible").first().click();
  await until(() => page.locator("#drive-reply.open .bf-row.branch").count().then(count => count === 1), "the branch unfolds as a row under Drive's line");
  await page.locator("#drive-reply .bf-row.branch button.bf-title").click();
  await until(() => page.locator("#drive-reply .bf-sum").isVisible(), "its title unfolds what Drive says it did");
  await page.locator("#drive-reply .bf-row.branch").hover();
  await capture("09-drive-branch");
  await page.locator("#drive-reply").getByRole("button", { name: "Discard", exact: true }).click();
  await until(() => page.locator("#branch-done").innerText().then(text => text.includes("Discarded Verify the Drive controls")), "what Discard did is its own quiet line");
  await pressAction("next-refresh");
  await until(() => page.locator("#briefing .bf-chip").innerText().then(text => text.includes("Drive has 3 ideas")), "Drive's chip names its ideas");
  assert(await page.evaluate(() => Boolean(document.querySelector("#desktop-toolbar #drive-sheet > #briefing")) && !document.querySelector("#stage #briefing, #composer-slot #briefing, #desktop-sidebar #briefing")), "Drive's line sits in its sheet on the top bar, not over the composer or in the sidebar");
  await openDrive();
  // Drive runs nothing on its own until you turn it on here (its own runs
  // spent plans while people were away); Turn off puts it back.
  await until(() => page.locator("#briefing .bf-chip").innerText().then(text => text.includes("runs only what you start")), "Drive runs only what you start until you turn it on");
  await capture("10-drive-off");
  await page.locator("#briefing").getByRole("button", { name: "Run on its own", exact: true }).click();
  await until(() => page.locator("#briefing .bf-chip").innerText().then(text => text.includes("starts the first after 20 quiet minutes") && text.includes("Turn off")), "Run on its own says when Drive starts");
  await capture("10-drive-auto");
  await openDrive();
  await page.locator("#briefing").getByRole("button", { name: "Turn off", exact: true }).click();
  await until(() => page.locator("#briefing .bf-chip").innerText().then(text => text.includes("Drive has 3 ideas") && text.includes("runs only what you start")), "Turn off puts it back to what you start");
  await page.locator("#briefing .bf-chev").click();
  await until(() => page.locator("#briefing .bf-word").innerText().then(text => text.includes("Three things I could do next")), "the line becomes Drive's reply");
  await until(() => page.locator("#drive-reply.open .bf-row").count().then(count => count === 3), "Drive's ideas unfold under its line");
  assert(await page.locator("#drive-reply .bf-row .bf-meta").first().innerText().then(text => text.includes("check bun test")), "each idea names the check that proves it");
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => { const reply = document.getElementById("drive-reply")!.getBoundingClientRect(), bar = document.getElementById("desktop-toolbar")!.getBoundingClientRect(); return reply.top >= bar.bottom && reply.bottom <= innerHeight && reply.right <= innerWidth; }), "the reply unfolds in the sheet under the top bar, inside the window");
  await page.locator("#drive-reply .bf-row").first().hover();
  await capture("10-drive-reply");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#drive-reply.open").count().then(count => count === 0), "Escape folds the reply away");
  await page.waitForTimeout(400);
  await capture("10-drive-line");
  await until(() => page.locator("#drive-sheet").isHidden(), "Escape puts the sheet away");
  await openDrive();
  await page.locator("#briefing .bf-word").click();
  await until(() => page.locator("#drive-reply.open").count().then(count => count === 1), "the chip's word opens it again");
  await page.locator("#briefing .bf-chev").click();
  await until(() => page.locator("#drive-reply").isHidden(), "the chevron folds it away");
  // A dev server started in the chat unfolds its live page under its step.
  await type(previewPrompt);
  await until(() => evaluate<boolean>("return Array.from(document.querySelectorAll('#approval .approval-row')).some(element => element.textContent.includes(arguments[0]));", ["Run"]), "the server's command asks first");
  await click("permission", { decision: "allow_once" });
  await textIncludes("The site is running.");
  const preview = page.locator("[data-preview]").last();
  await until(() => preview.isVisible(), "the running server's page unfolds under its step", 20_000);
  await until(() => page.frameLocator("[data-preview] iframe").last().locator("h1").innerText().then(text => text === "Fieldnote preview"), "the preview shows the live page");
  assert(await page.locator(".tool-row .verb", { hasText: "Serving" }).count() > 0, "the step says it is serving");
  await preview.getByRole("button", { name: "Phone", exact: true }).click();
  assert(await preview.locator(".pv-view.phone").count() === 1, "Phone narrows the page in place");
  await preview.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await capture("11-preview");
  await preview.getByRole("button", { name: "Output", exact: true }).click();
  await until(() => page.locator(".step-fold .fold-cmd .pv-back").last().isVisible(), "Output swaps the page for the command's output");
  await page.locator(".step-fold .fold-cmd .pv-back").last().click();
  await until(() => page.locator("[data-preview] iframe").last().isVisible(), "Preview brings the page back");
  // Point at it: a click inside the page lands as a chip named by the
  // element, with the file that writes it.
  await until(() => page.frameLocator("[data-preview] iframe").last().locator("#save").isVisible(), "the page is back with its button");
  const pointButton = preview.locator('.pv-btn[data-action="preview-point"]');
  await pointButton.click();
  await until(() => pointButton.evaluate(element => element.classList.contains("on")), "Point turns on in place");
  await page.keyboard.press("Escape");
  await until(() => pointButton.evaluate(element => !element.classList.contains("on")), "Esc puts the pointer away");
  await pointButton.click();
  await until(() => pointButton.evaluate(element => element.classList.contains("on")), "Point turns on again");
  await page.frameLocator("[data-preview] iframe").last().locator("#save").click();
  const pointChip = page.locator("#mention-chips .point-chip");
  await until(() => pointChip.isVisible(), "the clicked element lands in the composer as a chip");
  assert.equal(await pointChip.innerText(), "⌖ Save button ×");
  assert((await pointChip.getAttribute("title"))?.startsWith("site.html:2"), "the chip names the file that writes the element");
  assert(await pointButton.evaluate(element => !element.classList.contains("on")), "a pick puts the pointer away");
  await page.waitForTimeout(200);
  await capture("11-point");
  await pointChip.click();
  await until(() => pointChip.count().then(count => count === 0), "clicking the chip drops it");
  // Agents nearby: other agents (Heartbeat) sit on their projects' lines,
  // and a write to a file one of them changed asks first.
  const here = page.locator(`.sidebar-project[data-project="${f.workspace}"] .sidebar-agents`);
  await until(() => here.isVisible(), "this project's line shows the agent working in it", 20_000);
  assert.equal(await here.getAttribute("aria-label"), "1 agent working in workspace");
  assert(await page.locator(`.sidebar-project[data-project="${join(f.root, "sidebar-project")}"] .sidebar-agents .agent-mark[data-provider="codex"]`).isVisible(), "an agent on a paired machine shows on its own project");
  await here.click();
  const agentRow = page.locator(".sidebar-agent-row").first();
  await until(() => agentRow.isVisible(), "clicking the marks unfolds who is working");
  assert.equal(await agentRow.locator("span:not(.agent-mark)").innerText(), "Claude Code · this computer");
  await agentRow.hover();
  await agentRow.getByRole("button", { name: "Message" }).click();
  assert.equal(await page.locator("textarea").inputValue(), "Message Claude Code at claude@desktop-node/workspace-k3x7a: ", "Message starts a note to the agent");
  await page.locator("textarea").fill("");
  await type(overlapPrompt);
  const overlap = page.locator("#approval .approval-row.overlap");
  await until(() => overlap.isVisible(), "a write to a file another agent changed asks first");
  assert((await overlap.innerText()).includes("Claude Code"), "the line names the agent");
  assert((await overlap.innerText()).includes("notes.ts"), "the line names the file");
  await capture("12-agents-nearby");
  await page.locator("textarea").press("Enter");
  await textIncludes("I'll ask Claude Code before changing notes.ts.");
  assert.equal(readFileSync(join(f.workspace, "notes.ts"), "utf8"), "export const note = 'theirs';\n", "Enter asks first and leaves the other agent's change");
  // The model's question is a card in the conversation at the step that
  // asked it, with its suggestions as answers to pick; no step row and no
  // "interview". The turn carries on, and the composer stays a composer.
  await desktop!.evaluate(({ Notification }) => {
    (globalThis as any).banners = [];
    Notification.isSupported = () => true;
    Notification.prototype.show = function () { (globalThis as any).banners.push({ title: this.title, body: this.body, actions: this.actions.map(action => action.text), reply: this.hasReply }); (globalThis as any).lastBanner = this; };
  });
  await page.evaluate(() => { document.hasFocus = () => false; });
  await type(askPrompt);
  const ask = page.locator("#stage .ask-card");
  await until(() => ask.isVisible(), "the question shows in the conversation", 20_000);
  await until(() => desktop!.evaluate(() => (globalThis as any).banners as { body: string }[]).then(banners => banners.some(banner => banner.body === "Which direction do you want to take the CI failure now?")), "a question notifies while unfocused, saying the question");
  // The banner carries the suggestions and a reply field; keep it to answer from later.
  assert.deepEqual(await desktop!.evaluate(() => { const banner = (globalThis as any).lastBanner; (globalThis as any).asked = banner; return { actions: banner.actions.map((action: { text: string }) => action.text), reply: banner.hasReply }; }), { actions: ["Scope the test job", "Fix the typecheck", "Paste the logs first"], reply: true }, "the question's banner can answer it");
  // The turn carries on past the question; what it worked past leaves the
  // question parked at the end of its steps until the turn ends.
  const parked = page.locator("#stage .ask-parked");
  await until(() => parked.isVisible(), "a question the agent worked past waits at the end of its steps", 20_000);
  assert((await parked.innerText()).includes("Waits for your answer"), "the parked step says it waits for you");
  await page.waitForTimeout(700);
  await parked.scrollIntoViewIfNeeded();
  await capture("13-question-parked");
  releaseAsk();
  await textIncludes("Everything left depends on your pick.");
  await until(() => evaluate<boolean>("return !document.querySelector('#send-label .stop-word');"), "the asking turn has ended");
  await page.waitForTimeout(300);
  await desktop!.evaluate(() => { (globalThis as any).banners = []; });
  await page.evaluate(() => { document.hasFocus = () => true; });
  assert.equal(await page.locator(".tool-row", { hasText: "ask_user" }).count(), 0, "no step row names the tool");
  assert(!(await page.locator("#stage").innerText()).toLowerCase().includes("interview"), "nothing says interview");
  assert.equal(await ask.locator(".ask-choice:not(.ask-decide)").count(), 3, "the suggestions are answers to pick");
  assert.equal(await ask.locator(".ask-choice.first .rec").innerText(), "Recommended", "the first answer is the recommended one");
  assert.equal(await ask.locator(".ask-decide").count(), 1, "Let it decide is the last row");
  assert.equal(await parked.count(), 0, "a finished turn leaves only the card");
  assert.equal(await ask.locator(".ask-prev").count(), 0, "a first question has no Back");
  assert.equal(await page.locator("textarea").getAttribute("placeholder"), "Answer in your own words, or pick one above…");
  await page.waitForTimeout(500);
  await capture("13-question");
  assert(await page.evaluate(() => { const stage = document.getElementById("stage")!; return stage.scrollWidth <= stage.clientWidth && stage.scrollLeft === 0; }), "the question never pushes the chat sideways");
  assert(!(await page.locator("#briefing").innerText()).includes("Discarded"), "Drive's line only says what Drive is doing");
  // Typing in the composer never redraws the card; Enter would answer it.
  await page.evaluate(() => document.querySelector("#stage .ask-card")!.setAttribute("data-held", "1"));
  await page.locator("textarea").pressSequentially("war", { delay: 40 });
  await page.waitForTimeout(300);
  assert.equal(await ask.getAttribute("data-held"), "1", "typing never redraws the question");
  assert.equal(await evaluate<string>("return window.demesneInspect?.().host.questionDraft ?? '';"), "", "the composer doesn't answer an open question");
  await page.locator("textarea").fill("");
  // Answered from the banner's first button, as from Notification Center.
  await desktop!.evaluate(() => (globalThis as any).asked.emit("action", {}, 0));
  await textIncludes("Scoping the test job then.");
  await until(() => page.locator("#stage .ask-asked", { hasText: "Scope the test job" }).first().isVisible(), "the answered question folds into one Asked line");
  await until(() => evaluate<boolean>("return !document.querySelector('#send-label .stop-word');"), "the focused answer has completed");
  await page.waitForTimeout(300);
  assert.deepEqual(await desktop!.evaluate(() => (globalThis as any).banners), [], "focused completion does not notify");
  await page.evaluate(() => { delete (document as any).hasFocus; });
  // Enter while it works steers it: the words wait faintly at the end of the
  // guide, then sit where the model read them, in the same turn.
  await type(steerPrompt);
  await until(() => evaluate<boolean>("return Boolean(document.querySelector('#send-label .stop-word'));"), "the steer turn is running");
  await page.locator("textarea").fill(steerWords);
  await until(() => page.locator("#send-label").innerText().then(text => text.includes("steer")), "the composer says Enter steers");
  await page.locator("textarea").press("Enter");
  const pendingSteer = page.locator("#stage .tool-row.steer.pending");
  await until(() => pendingSteer.isVisible(), "the words wait on the guide");
  assert((await pendingSteer.innerText()).includes("on its way"));
  await capture("15-steer-pending");
  releaseSteer();
  await textIncludes("Looking in parser.ts instead.");
  const steered = page.locator("#stage .tool-row.steer:not(.pending)");
  await until(() => steered.isVisible(), "the words sit where the model read them");
  assert((await steered.innerText()).includes(`you: ${steerWords}`));
  // Finished reads, edits and writes between two commands are one line while
  // the turn works (pass 122 A); it opens to a row per step, each file by
  // its name first.
  await type(stretchPrompt);
  const stretch = page.locator("#stage .steps .explored.stretch").last();
  await until(() => stretch.locator("summary .verb").innerText().then(text => text === "Read 3 files").catch(() => false), "three finished reads fold into one line", 20_000);
  assert.equal(await page.locator("#stage .steps > .tool-row", { hasText: "read_files" }).count(), 0, "no row names the read tool");
  // The folded line is one line: icon, words and time in a row, not stacked
  // and centred (a stray rule once made the summary a column).
  assert.deepEqual(await stretch.locator("summary").evaluate(summary => { const style = getComputedStyle(summary); return [style.flexDirection, style.borderLeftWidth]; }), ["row", "0px"], "the folded line sits in one row");
  assert.equal(await stretch.locator(".tool-row").count(), 2, "the stretch keeps its two steps");
  assert(!(await stretch.locator(".tool-row").first().isVisible()), "the steps wait folded");
  await stretch.locator("summary").click();
  await until(() => stretch.locator(".tool-row").first().isVisible(), "the line opens to its rows");
  assert.deepEqual(await stretch.locator(".tool-row .target").allInnerTexts(), ["notes.ts, hello.ts", "hello.ts"], "a read of two files names both");
  await capture("15-stretch");
  releaseStretch();
  await textIncludes("Three files read.");
  assert.equal(await page.locator("#stage .request", { hasText: steerWords }).count(), 0, "steering is not a new message");
  await capture("15-steered");
  // Something broke: Drive's line says so and unfolds in place; no box on
  // the composer.
  await type(brokePrompt);
  await until(() => evaluate<boolean>("return Array.from(document.querySelectorAll('#approval .approval-row')).some(element => element.textContent.includes(arguments[0]));", ["Run"]), "the failing check asks first");
  await click("permission", { decision: "allow_once" });
  await textIncludes("The check fails now.");
  const broke = page.locator("#briefing .bf-word.bad");
  await until(() => broke.count().then(count => count > 0), "the failed check reaches the briefing", 30_000);
  await openDrive();
  await until(() => broke.isVisible(), "Drive's line says the check broke");
  assert.equal(await page.locator("#breakage, .breakage-card").count(), 0, "Drive's branches never float as cards");
  await broke.click();
  await until(() => page.locator("#drive-reply.open button", { hasText: "Fix in a worktree" }).isVisible(), "it unfolds with the fix");
  await page.waitForTimeout(400);
  await capture("14-broke");
  await page.locator("#drive-reply.open button", { hasText: "Not now" }).click();
  await until(() => broke.count().then(count => count === 0), "Not now puts it away");
  // Allowed three times, the fourth ask says so and Always takes Enter;
  // after that it never asks about that command again.
  for (let time = 1; time <= 3; time++) {
    await type(habitPrompt);
    await until(() => page.locator("#approval .approval-row").isVisible(), `the version check asks (${time})`);
    assert.equal(await page.locator("#approval .approval-note.habit").count(), 0, "no habit before the third allow");
    await click("permission", { decision: "allow_once" });
    await until(() => evaluate<boolean>("return !document.querySelector('#send-label .stop-word');"), "the version check finished");
  }
  await type(habitPrompt);
  const habit = page.locator("#approval .approval-note.habit");
  await until(() => habit.isVisible(), "the fourth ask knows it's a habit");
  assert((await habit.innerText()).includes("allowed 3×"));
  assert(await page.evaluate(() => { const code = document.querySelector("#approval .approval-row code")!; return code.scrollWidth <= code.clientWidth; }), "the command still fits on the row");
  assert((await page.locator("#approval button.allow").innerText()).includes("Always here"), "Always takes Enter");
  await capture("16-habit");
  await page.locator("textarea").press("Enter");
  await until(() => evaluate<boolean>("return !document.querySelector('#send-label .stop-word');"), "Always ran it");
  assert(readFileSync(join(f.home, ".demesne/config.toml"), "utf8").includes("--version"), "the rule is saved to your config");
  await type(habitPrompt);
  await textIncludes("Version checked.");
  await until(() => evaluate<boolean>("return !document.querySelector('#send-label .stop-word');"), "the fifth runs without asking");
  assert.equal(await page.locator("#approval .approval-row").count(), 0, "it no longer asks");
  // Threads (pass 232): the chat starts three threads on three different
  // jobs. One ribbon at the top of the chat holds every live thread, sorted
  // by what needs you; a line opens in place; a thread's question comes to
  // this chat; its full chat is a tab like any other; only Merge reaches main.
  await type(threadsPrompt);
  await textIncludes("Three threads are on it");
  const ribbon = page.locator("#threads-ribbon"), threadLines = ribbon.locator(".tr-item");
  await until(() => ribbon.isVisible(), "the chat's threads ribbon shows", 20_000);
  assert.equal(await page.locator("#thread-pane, #thread-tabs").count(), 0, "there is no split, no thread side and no thread tabs");
  assert(!(await page.locator("#app").evaluate(element => element.classList.contains("threads-on"))), "the window never splits");
  assert(!(await ribbon.locator(".plan-ribbon").evaluate(element => element.classList.contains("open"))), "the ribbon starts as its one bar");
  // Under the reply that started them: one quiet line of what it started.
  const begun = page.locator("#conversation .tr-begun");
  await until(() => begun.locator("button").count().then(count => count === 3), "the reply keeps one line of the threads it started");
  assert.match((await begun.innerText()).replace(/\s+/g, " "), /^Started Write the notes Write the greeting Write the farewell$/);
  await capture("17-threads-started");
  // The farewell thread asks: the bar names it, and its question comes to this chat under its name.
  await until(() => ribbon.locator(".pr-name").innerText().then(text => text === "Write the farewell asks you"), "the bar names the thread that asks", 30_000);
  await until(() => ribbon.locator(".pr-ct").innerText().then(text => text === "1 working · 1 ready"), "and counts the others, whatever each is on", 30_000);
  assert(await ribbon.locator(".plan-ribbon").evaluate(element => element.classList.contains("asks")), "the bar turns amber");
  const threadAsk = page.locator("#stage .ask-card", { hasText: "Should the farewell be formal?" });
  await until(() => threadAsk.isVisible(), "the thread's question comes to the chat that started it", 30_000);
  assert.equal((await threadAsk.locator(".ask-from").innerText()).trim(), "Write the farewell asks");
  await ribbon.locator(".pr-bar").click();
  await until(() => threadLines.count().then(count => count === 3), "the bar opens to one line per live thread");
  assert.deepEqual(await ribbon.locator(".tr-name").allInnerTexts(), ["Write the farewell", "Write the notes", "Write the greeting"], "what needs you is on top, then ready, then working");
  assert.deepEqual(await ribbon.locator(".tr-lights .th-light").evaluateAll(nodes => nodes.map(node => node.className)), ["th-light you", "th-light ready", "th-light work"], "one light per thread");
  assert.equal(await page.locator(".th-light").evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).animationName !== "none").length), 0, "no thread light moves");
  assert.equal(await ribbon.locator(".tr-item.you .tr-next").innerText(), "Answer");
  assert.equal(await ribbon.locator(".tr-item.ready .tr-next").innerText(), "Merge");
  assert.equal(await ribbon.locator(".tr-item.work .tr-next").count(), 0, "a working thread's line ends in its minutes, not a button");
  assert.match(await ribbon.locator(".tr-item.work .tr-end").innerText(), /^\d+m$/);
  await capture("17-threads-asks");
  await ribbon.locator(".tr-item.you .tr-next").click();
  await until(() => threadAsk.evaluate(element => element.classList.contains("nudge")), "Answer points at the question");
  await threadAsk.locator(".ask-choice").first().click();
  await until(() => ribbon.locator(".pr-name").innerText().then(text => text === "One thread working"), "answered from this chat, the thread goes on and comes back", 30_000);
  await until(() => ribbon.locator(".pr-ct").innerText().then(text => text === "2 ready"), "two are ready", 30_000);
  await until(() => page.locator("#stage .ask-card", { hasText: "Should the farewell be formal?" }).count().then(count => count === 0), "its question is gone");
  // A working thread's line opens in place: its last words and its last steps.
  await ribbon.locator(".tr-item.work .tr-row").click();
  await until(() => ribbon.locator(".tr-item.work .tr-say").innerText().then(text => text.includes("Waiting on the gate before writing the greeting.")).catch(() => false), "an open line shows the thread's last words", 20_000);
  await until(() => ribbon.locator(".tr-item.work .tr-peek .tool-row").count().then(count => count >= 1), "and its last steps");
  assert.equal(await ribbon.locator(".thinking").count(), 0, "never its thinking");
  assert.match(await ribbon.locator(".tr-item.work .tr-note").innerText(), /thread\/write-the-greeting/);
  await capture("17-threads-working");
  // A ready thread's line opens to what it changed, with Merge right there.
  await ribbon.locator(".tr-item.ready .tr-row", { hasText: "Write the notes" }).click();
  const notes = ribbon.locator(".tr-item.open");
  await until(() => notes.locator("button.tr-file").count().then(count => count === 1), "a ready line opens to the files it changed", 20_000);
  assert.match((await notes.locator(".tr-file").innerText()).replace(/\s+/g, " "), /^threads-a\.md \+1 −0$/);
  assert.equal(await notes.locator(".tr-say").innerText(), "Wrote threads-a.md with the notes.");
  await notes.locator("button.tr-file").click();
  await until(() => notes.locator(".tr-diff .a").innerText().then(text => text === "+# Notes").catch(() => false), "a file unfolds to its diff");
  assert(await notes.locator(".tr-go").isVisible(), "Merge is in the open line");
  assert.equal(await notes.locator(".tr-next").isVisible(), false, "so the word at the line's end steps aside");
  await capture("17-threads-review");
  // Delete lives in the open line and asks once more; the thread leaves the ribbon.
  await ribbon.locator(".tr-row", { hasText: "Write the farewell" }).click();
  await ribbon.locator(".tr-item.open .tr-link", { hasText: "Delete" }).click();
  await until(() => ribbon.locator(".tr-item.open .tr-link.armed").innerText().then(text => text === "Delete it and its branch"), "Delete asks once more");
  await ribbon.locator(".tr-item.open .tr-link.armed").click();
  await until(() => threadLines.count().then(count => count === 2), "a deleted thread leaves the ribbon", 20_000);
  await until(() => begun.locator(".tr-gone").innerText().then(text => text === "Write the farewell").catch(() => false), "the reply's line keeps its name");
  // A thread's full chat is a chat like any other: a tab with its ring, and one quiet line that says whose thread it is.
  const tabsBefore = await page.locator("#workspace-tabs .bar-tab").count();
  const closeThreadTab = async () => {
    const tab = page.locator("#workspace-tabs .bar-tab:has(.tab-light)").first();
    await tab.hover();
    await tab.locator(".bar-tab-close").click();
    await until(() => page.locator("#workspace-tabs .bar-tab").count().then(count => count === tabsBefore), "the thread's tab closes like any tab");
  };
  await ribbon.locator(".tr-row", { hasText: "Write the greeting" }).click();
  await ribbon.locator(".tr-item.open .tr-link", { hasText: "Open its chat" }).click();
  const brief = page.locator("#conversation .tr-brief");
  await until(() => brief.isVisible(), "the thread's chat opens on its brief, not its prompt", 20_000);
  assert.match((await brief.innerText()).replace(/\s+/g, " "), /^A thread of .+ · Add threads-b\.md with a Hello heading\. · Only touches threads-b\.md$/);
  await until(() => ribbon.isHidden(), "a thread's own chat has no ribbon");
  await until(() => page.locator("#workspace-tabs .bar-tab.on .tab-light .th-light").count().then(count => count === 1), "its tab carries its light");
  assert.equal(await page.locator("#workspace-tabs .bar-tab").count(), tabsBefore + 1, "it is one more tab in the one row of tabs");
  await textIncludes("Waiting on the gate before writing the greeting.");
  assert(await page.locator("#composer textarea").isVisible(), "with the chat's own composer");
  await capture("17-threads-chat");
  await brief.locator("button").click();
  await until(() => ribbon.isVisible(), "the brief's link is the way back");
  assert.equal(await threadLines.count(), 2, "and the ribbon is as you left it");
  await closeThreadTab();
  // The orchestrator's note to a thread is short and says what it is for:
  // the thread's chat shows it as the orchestrator's, never as "you".
  await type(threadNotePrompt);
  await textIncludes("Told the greeting thread.");
  releaseThread();
  await ribbon.locator(".tr-item.open .tr-link", { hasText: "Open its chat" }).click();
  const note = page.locator("#conversation .tool-row.steer.note");
  await until(() => note.isVisible(), "the thread's chat shows the orchestrator's note", 30_000);
  assert.match(await note.innerText(), /Orchestrator\s*The person wants a warmer hello/i);
  assert.equal(await page.locator("#conversation .tn-text").innerText(), "Keep the Hello heading, and add one friendly line under it.");
  await capture("17-threads-note");
  await page.locator("#conversation .tr-brief button").click();
  await until(() => ribbon.isVisible(), "back in the chat that started it");
  await closeThreadTab();
  // Every live thread is ready: Merge all, and still Merge on each line.
  await until(() => ribbon.locator(".pr-name").innerText().then(text => text === "Two threads ready to merge"), "the bar says both are ready", 30_000);
  await textIncludes("Ready, and it stayed inside its files.");
  const mergeAll = ribbon.locator(".tr-foot .tr-go");
  await until(() => mergeAll.isVisible(), "Merge all shows once every live thread is ready");
  assert.equal(await mergeAll.innerText(), "Merge all 2");
  assert.match((await ribbon.locator(".tr-foot").innerText()).replace(/\s+/g, " "), /^\+2 −0 in 2 files Merge all 2$/);
  assert(await ribbon.locator(".plan-ribbon").evaluate(element => element.classList.contains("still")), "nothing moves in the bar once nothing works");
  assert(!existsSync(join(f.workspace, "threads-a.md")), "nothing reaches the checkout before Merge");
  await capture("17-threads-ready");
  await mergeAll.click();
  await until(() => page.locator("#threads-foot .th-msg").innerText().then(text => text.includes("Merged all 2")).catch(() => false), "Merge says what it did", 30_000);
  assert(existsSync(join(f.workspace, "threads-a.md")) && existsSync(join(f.workspace, "threads-b.md")), "both threads reached the checkout");
  assert(!existsSync(join(f.workspace, "threads-c.md")), "the deleted thread's work never did");
  // Merged threads leave the ribbon; the reply's line stays as the record.
  await until(() => ribbon.isHidden(), "no live thread, no ribbon", 20_000);
  await until(() => begun.innerText().then(text => text.startsWith("Merged")), "the reply's line says they are merged");
  assert.equal(await begun.locator(".th-light.ok").count(), 2, "each merged thread's light is a tick");
  await capture("17-threads-merged");
  await begun.locator("button").first().click();
  await until(() => page.locator("#conversation .tr-brief").isVisible(), "a merged thread's name opens its chat", 20_000);
  await textIncludes("Wrote threads-a.md with the notes.");
  await page.locator("#conversation .tr-brief button").click();
  await until(() => begun.isVisible(), "and its brief leads back");
  await closeThreadTab();
  // Threads proposed first: the split shows before anything runs. The ribbon
  // opens on its own, each line ends in Start, and nothing has a branch yet.
  const branchList = () => Bun.spawnSync(["git", "branch", "--list", "thread/*"], { cwd: f.workspace }).stdout.toString();
  await type(proposePrompt);
  await textIncludes("Nothing has started yet.");
  await until(() => threadLines.count().then(count => count === 2), "the ribbon opens on its own for threads that wait for Start", 20_000);
  assert.equal(await ribbon.locator(".pr-name").innerText(), "Two threads proposed");
  assert.equal(await ribbon.locator(".pr-ct").innerText(), "not started");
  assert.deepEqual(await threadLines.locator(".tr-next").allInnerTexts(), ["Start", "Start"], "each proposed line ends in Start");
  assert.match((await threadLines.first().locator(".tr-words").innerText()).trim(), /^Only touches threads-d\.md$/);
  assert.match((await ribbon.locator(".tr-foot").innerText()).replace(/\s+/g, " "), /^Each gets its own branch · no file is shared Start all 2$/);
  assert.equal(await begun.last().locator(".tr-word").innerText(), "Proposed", "the reply's line says they are only proposed");
  assert.equal(await page.locator("textarea").getAttribute("placeholder"), "Change the split in your own words…");
  assert(!/write-the-(index|credits)/.test(branchList()), "a proposed thread has no branch yet");
  await capture("17-threads-proposed");
  // Start one: it runs like any thread, and the other still waits.
  await threadLines.filter({ hasText: "Write the index" }).locator(".tr-next").click();
  await until(() => ribbon.locator(".pr-name").innerText().then(text => text === "One thread ready to merge"), "a started thread runs and comes back", 30_000);
  assert.equal(await ribbon.locator(".pr-ct").innerText(), "1 proposed");
  assert(/write-the-index/.test(branchList()) && !/write-the-credits/.test(branchList()), "only the started thread has a branch");
  // Start the other: its first try stops. The bar names it, and its line ends in Try again.
  await threadLines.filter({ hasText: "Write the credits" }).locator(".tr-next").click();
  await until(() => ribbon.locator(".pr-name").innerText().then(text => text === "Write the credits stopped"), "the bar names the thread that stopped", 30_000);
  const stopped = threadLines.filter({ hasText: "Write the credits" });
  assert.equal(await stopped.locator(".tr-next").innerText(), "Try again");
  await stopped.locator(".tr-row").click();
  await until(() => stopped.locator(".tr-go").isVisible(), "a stopped line opens to why it stopped, with Try again");
  assert.match(await stopped.locator(".tr-say").innerText(), /The coding turn failed/);
  assert.match(await stopped.locator(".tr-note").innerText(), /Your branch is untouched/);
  assert.equal(await page.locator("textarea").getAttribute("placeholder"), "Continue the conversation…", "nothing waits for Start any more");
  await capture("17-threads-stopped");
  await stopped.locator(".tr-go").click();
  await until(() => ribbon.locator(".pr-name").innerText().then(text => text === "Two threads ready to merge"), "tried again, it finishes in its own chat and worktree", 30_000);
  await ribbon.locator(".tr-foot .tr-go").click();
  await until(() => ribbon.isHidden(), "both merge and leave the ribbon", 30_000);
  assert(existsSync(join(f.workspace, "threads-d.md")) && existsSync(join(f.workspace, "threads-e.md")), "the proposed threads' work reached the checkout once started and merged");
  // Right-click a chat in the sidebar (pass 136 A): Demesne's own menu, and
  // Delete asks once, in place, before the chat is gone for good.
  const chatRows = page.locator("#sidebar-projects .sidebar-item:not(:has([aria-current='page']))");
  const rowsBefore = await page.locator("#sidebar-projects .sidebar-item").count();
  await chatRows.last().click({ button: "right" });
  await until(() => page.locator("#row-menu").isVisible(), "right-click opens the chat's menu");
  const menuWords = await page.locator("#row-menu").innerText();
  assert(["Open", "Rename", "Archive", "Delete"].every(word => menuWords.includes(word)), `the chat's menu: ${menuWords}`);
  await capture("18-row-menu");
  await page.locator("#row-menu .danger").click();
  await until(() => page.locator("#row-menu .sure").isVisible(), "Delete asks once, in place");
  await page.locator("#row-menu .sure").click();
  await until(() => page.locator("#sidebar-projects .sidebar-item").count().then(count => count === rowsBefore - 1), "the chat is deleted", 20_000);
  await page.locator("#sidebar-projects .sidebar-project.active .sidebar-project-header").first().click({ button: "right" });
  await until(() => page.locator("#row-menu").innerText().then(text => text.includes("Show in Finder") && text.includes("Open another project to remove this one")).catch(() => false), "the open project's menu, which can't remove itself");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#row-menu").count().then(count => count === 0), "Esc closes the menu");
  // Another project goes with Remove from Demesne: its chats and its line.
  const otherProject = page.locator("#sidebar-projects .sidebar-project:not(.active) .sidebar-project-header").first();
  const projectsBefore = await page.locator("#sidebar-projects .sidebar-project").count();
  await otherProject.click({ button: "right" });
  await page.locator("#row-menu .danger").click();
  await page.locator("#row-menu .sure").click();
  await until(() => page.locator("#sidebar-projects .sidebar-project").count().then(count => count === projectsBefore - 1), "Remove from Demesne takes the project off the sidebar", 20_000);
  // Switching models resizes the context at once, before the new model's
  // first request.
  const sizeBefore = await page.locator("#composer-context").getAttribute("title");
  assert(sizeBefore?.includes("of 262.1k"), `the context starts at the first model's size: ${sizeBefore}`);
  smokeProcessor!.setModel = (id: string) => { smokeProcessor!.modelId = id; smokeProcessor!.contextCapacity = id === "desktop-small" ? 32768 : 262144; };
  await page.locator("#composer-model").click();
  await page.getByRole("textbox", { name: "Filter models" }).fill("desktop-small");
  await page.keyboard.press("Enter");
  await until(() => page.locator("#composer-context").getAttribute("title").then(title => Boolean(title?.includes("of 32.8k"))), "the context follows the model switch");
  console.log(JSON.stringify({ result: "passed", screenshots: output, checked: ["native Chromium rendering", "streaming thinking wrapping and disclosure", "composer submission", "file and command approvals", "actual edit and successful check", "Markdown/code/math", "inline diff and tabs-only header", "persisted project/session restore", "project grouping and drag ordering", "Drive empty/error states and mission controls", "daemon work survives app closure", "live preview", "agents nearby and the overlap line", "the model's question in the conversation", "breakage on Drive's line", "the context follows a model switch", "a mission linked to its chat, with notes", "Drive never waits on you, and its report", "steering a running turn", "words arrive softly", "ink in Appearance", "glass on Hyprland", "the folded quiet strip", "rest on a chat to see where it stands", "bring it back later", "its pull request on the row", "your plan's limit under the composer", "it learns your yes", "Home's paragraph of what happened, answering an approval from Home", "pointing at the live page", "one threads ribbon per chat, sorted by what needs you", "a thread's question answered from the chat that started it", "a thread's line opening to its steps, files and diffs", "deleting a thread from its line", "threads proposed first, started one by one", "Try again for a thread that stopped", "a thread's own chat as a normal tab", "right-click a chat or project"] }, null, 2));
  writeFileSync(join(output, "result.json"), JSON.stringify({ result: "passed", platform: process.platform, application, sessionId }, null, 2));
} catch (error) {
  if (desktop) {
    try { writeFileSync(join(output, "failure.txt"), await evaluate<string>("return document.body.innerText;")); await capture("failure"); } catch {}
    try {
      const sessions = (await f.client.listSessions()).map(session => ({ id: session.id, title: session.title, turns: session.turns.map(turn => [turn.content.slice(0, 40), turn.status]) }));
      const state = JSON.stringify({ window: await evaluate("return window.demesneInspect?.().host;"), sessions }, null, 2);
      writeFileSync(join(output, "failure-state.json"), state);
      console.error(`Desktop state at failure:\n${state}`);
    } catch {}
  }
  throw error;
} finally {
  release?.();
  try { await close(); } catch {}
  writeFileSync(join(output, "electron.log"), log);
  await f.close();
  heartbeatDaemon.stop(true);
}
