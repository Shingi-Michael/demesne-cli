import { createHash } from "node:crypto";
import {
  isRecord,
  isToday,
  optionNames,
  parseSteps,
  walkFor,
  withFoundryFiles,
  type FoundryArtifactDetail,
  type TryStep,
} from "@demesne/protocol";
import type { DemesneStore } from "@demesne/storage";
import { renderedPixels } from "./artifacts.ts";
import { lookShots } from "./foundry.ts";
import type { FoundryLook, FoundryTry } from "./foundry-look.ts";
import type { AgentTool } from "./tools.ts";

export type Observation = {
  selector: string;
  text?: string;
  style?: string;
  equals?: string;
};
type Receipt = {
  claim: string;
  check: string;
  outcome: string;
  today: string;

};
const guide =
  "Call foundry_compare for each option with id, option, steps, and expect:{selector,text} (exact visible text) or {selector,style,equals}. Use a selector shared by both variants where possible, never the option wrapper. Test the promised change; ordinary navigation that also passes on Today does not qualify.";

function comparison(artifact: FoundryArtifactDetail) {
  const names = artifact.kind === "html" ? optionNames(artifact.source) : [];
  const today = names.findIndex(isToday);
  return today >= 0 && names.some((n) => !isToday(n))
    ? { names, today }
    : undefined;
}
function revision(a: FoundryArtifactDetail) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        a.version,
        a.source,
        a.files,
        a.versions[0]?.why,
        a.versions[0]?.stage,
        a.shots,
      ]),
    )
    .digest("hex");
}
function expectation(value: unknown): Observation {
  if (
    !isRecord(value) ||
    typeof value.selector !== "string" ||
    !value.selector.trim() ||
    value.selector.length > 240 ||
    /data-option|:has\(|:scope|^\s*(html|body|section|d-compare|\*)\s*$/i.test(
      value.selector,
    )
  )
    throw Error(
      "Use a selector for the actual control or result inside the option.",
    );
  if (
    typeof value.text === "string" &&
    value.text.trim() &&
    value.text.length <= 300 &&
    value.style === undefined
  )
    return { selector: value.selector, text: value.text.trim() };
  if (
    typeof value.style === "string" &&
    /^[a-z][a-z-]{0,50}$/.test(value.style) &&
    typeof value.equals === "string" &&
    value.equals.length <= 150 &&
    value.equals.trim()
  )
    return {
      selector: value.selector,
      style: value.style,
      equals: value.equals.trim(),
    };
  throw Error(
    "expect needs exact visible text, or a computed CSS style and its expected value.",
  );
}

export class ComparisonProof {
  private receipts = new Map<
    string,
    { revision: string; options: Map<string, Receipt> }
  >();
  constructor(
    private store: DemesneStore,
    private look?: FoundryLook,
    private tryer?: FoundryTry,
  ) {}

  status(turnId: string, required = new Set<string>()) {
    const missing: string[] = [],
      evidence: string[] = [];
    for (const { id, version } of this.store.foundryInTurn(turnId)) {
      const a = this.store.getFoundryArtifact(id, version);
      if (!a) continue;
      const group = comparison(a);
      if (!group) {
        if (required.has(id)) missing.push(a.title + ": restore Today and the proposed options before verifying");
        continue;
      }
      required.add(id);
      const entry = this.receipts.get(id);
      const stamp = revision(a);
      for (const name of group.names.filter((n) => !isToday(n))) {
        const r =
          entry?.revision === stamp ? entry.options.get(name) : undefined;
        if (r)
          evidence.push(
            `${name}: ${r.claim} — ${r.check}. Today: ${r.today}; option: ${r.outcome}.`,
          );
        else missing.push(`${a.title} (${id}), ${name}`);
      }
    }
    return { missing, evidence };
  }

  tool(): AgentTool {
    return {
      definition: {
        name: "foundry_compare",
        description:
          "Prove one option's walkthrough claim against Today. Same actions and assertion on both; return observed results and pictures.",
        inputSchema: {
          type: "object",
          properties: {
            id: { type: "string" },
            option: { type: "string" },
            claim: {
              type: "string",
              description:
                "The specific user-visible difference being tested; defaults to the named walkthrough’s differs.",
            },
            steps: {
              type: "array",
              maxItems: 12,
              items: {
                type: "object",
                properties: {
                  click: { type: "string" },
                  type: { type: "string" },
                  into: { type: "string" },
                  key: { type: "string" },
                  hover: { type: "string" },
                  scroll: { type: "number" },
                  wait: { type: "number" },
                },
                additionalProperties: false,
              },
              description:
                'Examples: [{"click":"+3"},{"click":"Research"}] or [{"type":"Res","into":"Search"}]',
            },
            expect: {
              type: "object",
              properties: {
                selector: { type: "string" },
                text: { type: "string" },
                style: { type: "string" },
                equals: { type: "string" },
              },
              required: ["selector"],
            },
          },
          required: ["id", "option", "expect"],
          additionalProperties: false,
        },
      },
      permission: () => null,
      execute: async () => {
        throw Error("Comparison evidence requires the desktop renderer.");
      },
      executeWithArtifacts: async (input, ctx) => {
        if (
          !isRecord(input) ||
          typeof input.id !== "string" ||
          typeof input.option !== "string"
        )
          throw Error(guide);
        const a = this.store.getFoundryArtifact(input.id);
        if (
          !a ||
          !ctx.turnId ||
          !this.store.foundryInTurn(ctx.turnId).some((v) => v.id === a.id)
        )
          throw Error("Comparison unavailable in this chat.");
        const group = comparison(a),
          index = group?.names.indexOf(input.option) ?? -1;
        if (
          !group ||
          index < 0 ||
          index === group.today ||
          new Set(group.names).size !== group.names.length
        )
          throw Error(
            "Choose an exact, uniquely named proposal in a Today comparison. Available: " +
              JSON.stringify(group?.names ?? []),
          );
        const claim = walkFor(a.versions[0]?.why?.walk, input.option)?.differs ||
          (typeof input.claim === "string" ? input.claim.trim().slice(0, 400) : "");
        if (!claim)
          throw Error(
            "Repeat foundry_compare with claim set to a sentence describing this option’s user-visible difference.",
          );
        if (!this.look || !this.tryer)
          throw Error(
            "Desktop comparison renderer unavailable; this comparison remains unverified.",
          );
        const expect = expectation(input.expect);
        const steps: TryStep[] =
          input.steps === undefined ||
          (Array.isArray(input.steps) && !input.steps.length)
            ? []
            : parseSteps(input.steps);
        const stamp = revision(a),
          key = input.option;
        let entry = this.receipts.get(a.id);
        if (entry?.revision !== stamp) {
          entry = { revision: stamp, options: new Map() };
          this.receipts.set(a.id, entry);
          if (this.receipts.size > 256)
            this.receipts.delete(this.receipts.keys().next().value!);
        }
        entry.options.delete(key);
        const shots = await lookShots(this.store, a.id);
        const page = {
          title: a.title,
          kind: a.kind,
          source: withFoundryFiles(a.source, a.files),
          shots,
        };
        const phone = a.versions[0]?.stage?.surface?.frame === "phone";
        const pictures: { name: string; png: string; pixels: string }[] = [];
        for (const [option, name] of group.names.entries()) {
          const result = await this.look(
            { ...page, option, phone },
            ctx.signal,
          );
          const png = result?.pages[0]?.png;
          if (!png || result?.errors.length)
            throw Error(
              "Could not render " + name + " cleanly; comparison unverified.",
            );
          pictures.push({ name, png, pixels: await renderedPixels(png) });
        }
        const identical = pictures.filter(
          (p, i) => i !== index && p.pixels === pictures[index]!.pixels,
        );
        if (identical.length)
          throw Error(
            key +
              " renders identically to " +
              identical.map((p) => p.name).join(", ") +
              ". Show the claimed change in the comparison scenario and retest.",
          );
        const plan = { steps, width: phone ? 390 : 1280, expect };
        const run = (option: number) =>
          this.tryer!({ ...page, option }, plan, ctx.signal);
        const before = await run(group.today),
          after = await run(index);
        if (
          !before?.observation ||
          !after?.observation ||
          before.steps.length !== steps.length ||
          before.errors.length ||
          after.errors.length
        )
          throw Error(
            "Renderer did not return a clean, scoped observation for both options.",
          );
        if (
          !after.observation.matches ||
          after.steps.length !== steps.length ||
          after.steps.some((s) => !s.ok)
        )
          throw Error(
            "Option failed its test: " +
              JSON.stringify({
                observed: after.observation,
                steps: after.steps,
              }),
          );
        if (steps.length && after.initialMatches)
          throw Error(
            "The expected outcome was already present before the actions. Assert the state the actions produce.",
          );
        if (before.observation.matches)
          throw Error(
            "Today also passes this test. Test the change claimed by this option.",
          );
        // A claimed reveal can look successful if an allegedly hidden item was
        // already clickable. Try the final action alone in a fresh proposal.
        if (steps.length > 1 && "click" in steps[steps.length - 1]!) {
          const shortcut = await this.tryer({ ...page, option: index }, { ...plan, steps: steps.slice(-1) }, ctx.signal);
          if (!shortcut?.observation || shortcut.errors.length) throw Error("Could not verify the initial state of the final control.");
          if (shortcut.steps[0]?.ok && shortcut.observation.matches)
            throw Error("The final click already achieves the outcome without the preceding actions. Test the feature-specific change or fix the initial state.");
        }
        const latest = this.store.getFoundryArtifact(a.id);
        if (!latest || revision(latest) !== stamp)
          throw Error(
            "Comparison changed during verification; test the current revision.",
          );
        const check = [
          ...after.steps.map((s) => s.step),
          expect.selector +
            " " +
            (expect.style ?? "text") +
            " = " +
            (expect.equals ?? expect.text),
        ].join(" → ");
        const receipt = {
          claim,
          check,
          outcome: after.observation.value,
          today: [
            ...before.steps.filter((s) => !s.ok).map((s) => s.said),
            before.observation.value,
          ].join("; "),

        };
        entry.options.set(key, receipt);
        return {
          text: JSON.stringify({ option: key, ...receipt }),
          images: [group.today, index].map((i) => ({
            filename: "foundry-look-" + i + ".png",
            mimeType: "image/png",
            data: Buffer.from(pictures[i]!.png, "base64"),
          })),
        };
      },
    };
  }
}
export const comparisonGuide = guide;
