import { expect, test } from "bun:test";
import { wholeCatalog } from "../src/providers-from-config.ts";

test("Claude and Gemini saved with only their default model offer every model their key can use", () => {
  const claude = { id: "Anthropic", url: "https://api.anthropic.com/v1", model: "claude-opus-5-5", allowedModels: ["claude-opus-5-5"] };
  const gemini = { id: "Google AI Studio", url: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-4-argon", allowedModels: ["gemini-4-argon"] };
  expect(wholeCatalog(claude).allowedModels).toBeUndefined();
  expect(wholeCatalog(gemini).allowedModels).toBeUndefined();
  // A list you wrote yourself, and other providers, stay as they are.
  expect(wholeCatalog({ ...claude, allowedModels: ["claude-opus-5-5", "claude-haiku-5-5"] }).allowedModels).toHaveLength(2);
  expect(wholeCatalog({ id: "Local", url: "http://127.0.0.1:1234/v1", model: "qwen", allowedModels: ["qwen"] }).allowedModels).toEqual(["qwen"]);
});
