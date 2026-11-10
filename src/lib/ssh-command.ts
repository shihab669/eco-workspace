export interface ParsedSsh {
  host: string;
  port: number;
  user: string;
}

/**
 * Reads host, user and port out of a shell command such as
 * `ssh root@10.0.0.5`, `ssh -p 2222 deploy@host`, or a full sshpass line.
 * Returns null when the command is not an ssh call.
 */
export function parseSshCommand(command: string): ParsedSsh | null {
  const tokens = command.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  const start = tokens.findIndex((token) => /(^|\/)ssh$/.test(token.replace(/^["']|["']$/g, "")));
  if (start === -1) return null;

  let port = 22;
  let target = "";
  for (let index = start + 1; index < tokens.length; index += 1) {
    const token = tokens[index].replace(/^["']|["']$/g, "");
    if (token === "-p") {
      const value = Number(tokens[index + 1]);
      if (Number.isInteger(value) && value > 0) port = value;
      index += 1;
      continue;
    }
    if (/^-p\d+$/.test(token)) {
      const value = Number(token.slice(2));
      if (value > 0) port = value;
      continue;
    }
    if (["-o", "-i", "-l", "-F", "-J", "-e"].includes(token)) {
      index += 1;
      continue;
    }
    if (token.startsWith("-")) continue;
    target = token;
    break;
  }

  if (!target) return null;
  const at = target.lastIndexOf("@");
  const user = at > 0 ? target.slice(0, at) : "root";
  const host = at > 0 ? target.slice(at + 1) : target;
  if (!host) return null;
  return { host, port, user };
}
