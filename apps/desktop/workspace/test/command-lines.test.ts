import { expect, test } from "bun:test";
import { commandLines, scriptOf, shellLines } from "../command-lines.ts";

test("a long script puts every command on its own line, the last ones too", () => {
  const script = `for shop in lisbon porto; do curl -s "https://api/$shop; rm x" -d @out/$shop.json; done && rm -rf out/*.json && git push origin main`;
  expect(commandLines(["sh", "-c", script])).toEqual({
    lines: ["for shop in lisbon porto; do", `  curl -s "https://api/$shop; rm x" -d @out/$shop.json;`, "done", "&& rm -rf out/*.json", "&& git push origin main"],
    words: "a script of 3 commands",
  });
});

test("quotes, subshells, comments and here-documents keep their text as it is", () => {
  expect(shellLines(`echo "a && b; c" && (cd x && y; z) # then; done`)).toEqual([`echo "a && b; c"`, "&& (cd x && y; z) # then; done"]);
  expect(shellLines("cat <<EOF > x\n  a && b\nEOF\nrm x\n")).toEqual(["cat <<EOF > x", "  a && b", "EOF", "rm x"]);
  expect(shellLines("if a; then b; else c; fi")).toEqual(["if a; then", "  b;", "else", "  c;", "fi"]);
});

test("nothing is ever lost or reworded, whatever the script", () => {
  const bare = (text: string) => text.replace(/\s+/g, "");
  for (const script of [`echo 'open && x`, "a;;b", "case $x in a) echo 1;; esac; rm y", "a() { rm -rf /; }; a", "x=${y:-z;w} && echo \\; ok", "a|b||c&&d;e&f", "echo `date; ls` ; rm x", "", "   "])
    expect(bare(shellLines(script).join(""))).toBe(bare(script));
});

test("only a known shell's -c is unwrapped; anything else is shown as it runs", () => {
  expect(scriptOf(["/bin/bash", "-lc", "ls"])).toBe("ls");
  expect(scriptOf(["/tmp/sh", "-c", "ls"])).toBeNull();
  expect(scriptOf(["sh", "-c", "ls", "more"])).toBeNull();
  expect(commandLines(["/tmp/sh", "-c", "a && b"]).lines).toEqual(["/tmp/sh -c 'a && b'"]);
  expect(commandLines(["rm", "-rf", "a b", "it's"])).toEqual({ lines: [`rm -rf 'a b' 'it'\\''s'`], words: "a long command" });
});
