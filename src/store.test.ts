import { describe, expect, it } from "vitest";
import { nextTerminalNumber, type TerminalModel } from "./store";

const terminal = (title: string): TerminalModel => ({
  id: title,
  title,
  kind: "shell",
  cwd: "/",
});

describe("nextTerminalNumber", () => {
  it("does not reuse a title after a lower pane closed", () => {
    const terminals = ["Terminal 2", "Terminal 3", "Terminal 4"].map(terminal);
    expect(nextTerminalNumber(terminals)).toBe(5);
  });

  it("starts at one on an empty workspace", () => {
    expect(nextTerminalNumber([])).toBe(1);
  });

  it("skips agent titles that look like terminal names", () => {
    expect(nextTerminalNumber([terminal("Terminal 1"), terminal("Terminal 2")])).toBe(3);
  });
});
