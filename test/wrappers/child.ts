import { spawnSync } from "node:child_process";

/** Repository root (the wrappers run with it as the working directory). */
export const ROOT = process.cwd();

export type Run = { status: number; output: string };

/**
 * Runs a command line to completion in the repository root and returns its exit status and combined output.
 * KANEKI_EVIDENCE_FILE is removed from the child's environment, so evidence() calls inside the child run do not
 * write to this run's evidence file. A child that cannot start or is killed reports a non-zero status (-1).
 */
export function run(command: string): Run {
  const env = { ...process.env };
  delete env.KANEKI_EVIDENCE_FILE;
  const res = spawnSync(command, { cwd: ROOT, env, shell: true, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return { status: res.status ?? -1, output: `${res.stdout ?? ""}${res.stderr ?? ""}${res.error ? `\n${res.error.message}` : ""}` };
}

/** The last lines of a child's output, for a note on a failed check. */
export const tail = (output: string, lines = 15) => output.trimEnd().split("\n").slice(-lines).join("\n");
