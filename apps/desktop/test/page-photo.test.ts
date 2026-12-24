import { expect, test } from "bun:test";
import { photo } from "../electron/page-photo.ts";

const picture = (empty = false) => ({ isEmpty: () => empty }) as never;
/// A page that answers each ask for a picture in turn, the last one from then on.
const page = (...answers: (() => Promise<never>)[]) => {
  let asked = 0;
  return { capturePage: () => answers[Math.min(asked++, answers.length - 1)]!(), isDestroyed: () => false, asked: () => asked };
};

test("a picture that fails while the page changes size is asked for again", async () => {
  const one = page(() => Promise.reject(new Error("UnknownVizError")), async () => picture(true), async () => picture());
  expect(await photo(one, 1000)).not.toBeNull();
  expect(one.asked()).toBe(3);
});

test("a page that never gives one is not waited for past its time, or asked for ever", async () => {
  const started = Date.now();
  expect(await photo(page(() => new Promise<never>(() => {})), 80)).toBeNull();
  expect(Date.now() - started).toBeLessThan(1000);
  const failing = page(() => Promise.reject(new Error("no")));
  expect(await photo(failing, 5000)).toBeNull();
  expect(failing.asked()).toBe(8);
});
