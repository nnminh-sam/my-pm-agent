import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evidence } from "../support/kaneki-evidence.mjs";
import { run, tail, type Run } from "./child";

// src/lib/auth/flow.test.ts has two known flaky tests (scrypt "Deriving bits failed", countUsers). One rerun of
// `npm test` is allowed, and only when every failed test belongs to that file.
const FLAKY_FILE = "src/lib/auth/flow.test.ts";
const ROUTES = ["/api/v1/ops", "/api/v1/ops/[name]"];

type VitestJson = { testResults?: { name: string; assertionResults?: { status: string; fullName: string }[] }[] };

/** `npm test`, with a JSON report next to the default output so the failed tests can be named. */
function npmTest(report: string): Run {
  return run(`npm test -- --reporter=default --reporter=json --outputFile.json="${report}"`);
}

/** Failed tests of a run as `file :: name`, or undefined when the report is missing or unreadable. */
function failures(report: string): string[] | undefined {
  try {
    const json = JSON.parse(readFileSync(report, "utf8")) as VitestJson;
    const rel = (file: string) => path.relative(process.cwd(), file).split(path.sep).join("/");
    return (json.testResults ?? []).flatMap((file) =>
      (file.assertionResults ?? []).filter((t) => t.status === "failed").map((t) => `${rel(file.name)} :: ${t.fullName}`),
    );
  } catch {
    return undefined;
  }
}

/** Route names printed by `next build` in its route table, e.g. "├ ƒ /api/v1/ops/[name]". */
const listed = (output: string, route: string) => output.split("\n").some((line) => line.trimEnd().split(/\s+/).includes(route));

describe("TC-12: project checks pass", () => {
  it("TC-12: typecheck, lint, npm test and build exit 0", () => {
    const typecheck = run("npm run typecheck");
    evidence("TC-12.a1", { observed: typecheck.status, expected: 0, note: typecheck.status === 0 ? undefined : tail(typecheck.output) });

    const lint = run("npm run lint");
    evidence("TC-12.a2", { observed: lint.status, expected: 0, note: lint.status === 0 ? undefined : tail(lint.output) });

    const dir = mkdtempSync(path.join(tmpdir(), "tc-12-"));
    let test: Run;
    let note: string | undefined;
    try {
      test = npmTest(path.join(dir, "first.json"));
      if (test.status !== 0) {
        const failed = failures(path.join(dir, "first.json"));
        const known = failed !== undefined && failed.length > 0 && failed.every((f) => f.startsWith(`${FLAKY_FILE} ::`));
        if (known) {
          note = `rerun after known flaky failures in ${FLAKY_FILE}: ${failed.join("; ")}`;
          test = npmTest(path.join(dir, "second.json"));
        } else {
          note = `no rerun (${failed === undefined ? "no failure report" : `failed: ${failed.join("; ")}`})\n${tail(test.output)}`;
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    evidence("TC-12.a3", { observed: test.status, expected: 0, note: note ?? (test.status === 0 ? undefined : tail(test.output)) });

    const build = run("npm run build");
    const missing = ROUTES.filter((r) => !listed(build.output, r));
    evidence("TC-12.a4", {
      observed: build.status === 0 && missing.length === 0 ? 0 : build.status || 1,
      expected: 0,
      note: build.status === 0 ? (missing.length ? `routes not listed: ${missing.join(", ")}` : undefined) : tail(build.output),
    });

    expect(typecheck.status).toBe(0);
    expect(lint.status).toBe(0);
    expect(test.status).toBe(0);
    expect(build.status).toBe(0);
    expect(missing).toEqual([]);
  });
});
