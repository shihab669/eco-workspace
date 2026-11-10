import { describe, expect, it } from "vitest";
import { parseSshCommand } from "./ssh-command";

describe("parseSshCommand", () => {
  it("reads the default ssh line", () => {
    expect(parseSshCommand("ssh root@187.127.177.102")).toEqual({
      host: "187.127.177.102",
      port: 22,
      user: "root",
    });
  });

  it("reads a custom port and user", () => {
    expect(parseSshCommand("ssh -p 2222 deploy@example.com")).toEqual({
      host: "example.com",
      port: 2222,
      user: "deploy",
    });
    expect(parseSshCommand("ssh -p2222 deploy@example.com")).toEqual({
      host: "example.com",
      port: 2222,
      user: "deploy",
    });
  });

  it("ignores options with values before the target", () => {
    expect(parseSshCommand("ssh -o StrictHostKeyChecking=no -i ~/.ssh/id root@host")).toEqual({
      host: "host",
      port: 22,
      user: "root",
    });
  });

  it("defaults the user to root when only a host is given", () => {
    expect(parseSshCommand("ssh 10.0.0.5")).toEqual({
      host: "10.0.0.5",
      port: 22,
      user: "root",
    });
  });

  it("returns null for commands that are not ssh", () => {
    expect(parseSshCommand("opencode")).toBeNull();
    expect(parseSshCommand("ssh")).toBeNull();
    expect(parseSshCommand("")).toBeNull();
  });
});
