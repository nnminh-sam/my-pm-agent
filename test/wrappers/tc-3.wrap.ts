import { describe, expect, it } from "vitest";
import { evidence } from "../support/kaneki-evidence.mjs";
import { run, tail } from "./child";

// The four existing test files the registry refactor must leave unedited and green (plan TI-3).
const FILES = [
  "src/lib/mcp/server.test.ts",
  "src/lib/mcp/task-context.test.ts",
  "src/lib/mcp/task-github.test.ts",
  "src/lib/lifecycle-api.test.ts",
];
// The commit the ticket branched from; origin/main moves, so the comparison is pinned to this one.
const BASE = "7873e8e";

describe("TC-3: existing MCP and lifecycle tests pass without edits", () => {
  it("TC-3: the four test files pass and are unchanged since the base commit", () => {
    const tests = run(`npx vitest run ${FILES.join(" ")}`);
    evidence("TC-3.a1", { observed: tests.status, expected: 0, note: tests.status === 0 ? undefined : tail(tests.output) });

    // Each file must exist at the base commit, otherwise an empty diff would prove nothing.
    const missing = FILES.filter((f) => run(`git cat-file -e ${BASE}:${f}`).status !== 0);
    const diff = run(`git diff --name-only ${BASE} -- ${FILES.join(" ")}`);
    const changed = diff.output.split("\n").map((l) => l.trim()).filter(Boolean);
    const count = diff.status === 0 && missing.length === 0 ? changed.length : -1;
    evidence("TC-3.a2", {
      observed: count,
      expected: 0,
      note: count === 0 ? undefined : `exit ${diff.status}; missing at base: ${missing.join(", ") || "none"}; changed: ${changed.join(", ") || "none"}`,
    });

    expect(tests.status).toBe(0);
    expect(count).toBe(0);
  });
});
