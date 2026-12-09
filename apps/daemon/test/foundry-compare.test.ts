import sharp from "sharp";
import { expect, test } from "bun:test";
import { DemesneStore } from "@demesne/storage";
import { ComparisonProof } from "../src/foundry-compare.ts";
import type { FoundryTry } from "../src/foundry-look.ts";

test("only distinct, tested outcomes count, and edits to the same version invalidate them", async () => {
  const store = new DemesneStore(":memory:");
  try {
    const { session } = store.createSession("Tabs");
    const { turn } = store.createTurn(session.id, "Compare chat tabs");
    const context = {
      turnId: turn.id,
      sessionId: session.id,
      workspaceRoot: "/tmp",
      signal: new AbortController().signal,
    };
    const source =
      '<d-compare><section data-option="Today">One</section><section data-option="A">Two</section><section data-option="B">Three</section></d-compare>';
    const why = {
      direction: "Tabs",
      look: "Chat",
      dropped: "",
      walk: ["A", "B"].map((option) => ({
        option,
        what: option,
        why: "Layout",
        differs: "Opens hidden chats",
        parts: [],
      })),
    };
    const page = store.saveFoundryArtifact({
      kind: "html",
      title: "Tabs",
      source,
      why,
      sessionId: session.id,
      turnId: turn.id,
    });
    let baselinePasses = true,
      identical = false;
    const tryer: FoundryTry = async (p, plan) => ({
      width: 1280,
      steps: plan.steps.map(() => ({
        ok: true,
        step: "click",
        said: "changed",
      })),
      tree: [],
      errors: [],
      pictures: [],
      observation: {
        matches: p.option !== 0 || baselinePasses,
        value: p.option === 0 && !baselinePasses ? "Alpha" : "Research",
      },
    });
    const images = await Promise.all(
      ["black", "red", "white"].map((background) =>
        sharp({ create: { width: 2, height: 2, channels: 4, background } })
          .png()
          .toBuffer(),
      ),
    );
    const proof = new ComparisonProof(
      store,
      async (p) => ({
        pages: [
          {
            width: 1280,
            height: 800,
            issues: [],
            png: images[identical ? 0 : p.option!]!.toString("base64"),
          },
        ],
        errors: [],
      }),
      tryer,
    );
    const verify = (option: string, steps = [{click:"More"}]) =>
      proof.tool().executeWithArtifacts!(
        {
          id: page.id,
          option,
          steps,
          expect: { selector: "h2", text: "Research" },
        },
        context,
      );
    await expect(verify("A")).rejects.toThrow("Today also passes");
    identical = true;
    baselinePasses = false;
    await expect(verify("A")).rejects.toThrow("identically");
    identical = false;
    await expect(verify("A", [{click:"More"}, {click:"Research"}])).rejects.toThrow("without the preceding actions");
    await verify("A");
    expect(proof.status(turn.id).missing).toHaveLength(1);
    await verify("B");
    expect(proof.status(turn.id).missing).toHaveLength(0);
    expect(proof.status(turn.id).evidence.join(" ")).toContain("Research");
    store.saveFoundryArtifact({
      id: page.id,
      source: source + "<!-- revision -->",
      why,
      turnId: turn.id,
      sessionId: session.id,
    });
    expect(proof.status(turn.id).missing).toHaveLength(2);
  } finally {
    store.close();
  }
});
