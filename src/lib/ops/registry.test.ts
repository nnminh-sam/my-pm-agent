import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evidence } from "../../../test/support/kaneki-evidence.mjs";
import { OPS, getOp } from "./index";

const NAMES = [
  "get_overview",
  "list_tasks",
  "get_task",
  "create_tasks",
  "update_task",
  "add_comment",
  "log_time",
  "reorder_tasks",
  "list_milestones",
  "get_milestone",
  "create_milestone",
  "update_milestone",
  "list_projects",
  "get_project",
  "create_project",
  "update_project",
  "get_next",
  "get_lifecycle",
  "pass_check",
  "fail_check",
  "waive_check",
  "reopen_check",
  "advance_stage",
  "record_deployment",
  "set_playbook_version",
  "sync_playbook",
  "get_schedule",
  "get_estimation_stats",
  "update_settings",
];

const srcDir = path.resolve(__dirname, "..", "..");

describe("ops registry", () => {
  it("TC-1: holds the 29 ops in MCP order", () => {
    const names = OPS.map((op) => op.name);
    evidence("TC-1.a1", { observed: OPS.length, expected: 29 });
    expect(OPS).toHaveLength(29);
    evidence("TC-1.a2", { observed: names, expected: NAMES });
    expect(names).toEqual(NAMES);
    const duplicates = names.length - new Set(names).size;
    evidence("TC-1.a3", { observed: duplicates, expected: 0 });
    expect(duplicates).toBe(0);
    evidence("TC-1.a4", { observed: getOp("nope"), expected: undefined });
    expect(getOp("nope")).toBeUndefined();
    expect(getOp("get_overview")?.name).toBe("get_overview");
  });

  it("TC-4: every WebMCP tool is a registry name and the prompts are unchanged", () => {
    const route = readFileSync(path.join(srcDir, "app/api/mcp/route.ts"), "utf8");
    const list = /experimental_webMcp:\s*\{\s*tools:\s*\[([^\]]*)\]/.exec(route)![1];
    const webMcp = [...list.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    const missing = webMcp.filter((name) => !getOp(name));
    expect(webMcp).toHaveLength(13);
    evidence("TC-4.a1", { observed: missing.length, expected: 0 });
    expect(missing).toEqual([]);

    const diff = spawnSync("git", ["diff", "--numstat", "HEAD", "--", "src/lib/mcp/prompts.ts"], { cwd: path.resolve(srcDir, ".."), encoding: "utf8" });
    expect(diff.status).toBe(0);
    const changedLines = diff.stdout.trim() ? diff.stdout.trim().split("\n").length : 0;
    evidence("TC-4.a2", { observed: changedLines, expected: 0 });
    expect(changedLines).toBe(0);

    const server = readFileSync(path.join(srcDir, "lib/mcp/server.ts"), "utf8");
    const prompts = server.match(/server\.registerPrompt\(/g)?.length ?? 0;
    evidence("TC-4.a3", { observed: prompts, expected: 6 });
    expect(prompts).toBe(6);
  });

  it("TC-7: no non-test file under src/lib/ops imports next or the MCP SDK", () => {
    const dir = path.join(srcDir, "lib", "ops");
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    const forbidden = /from\s+["'](?:next(?:\/[^"']*)?|@modelcontextprotocol\/[^"']*)["']/;
    const matches = files.filter((f) => forbidden.test(readFileSync(path.join(dir, f), "utf8")));
    expect(files.length).toBeGreaterThan(29);
    evidence("TC-7.a1", { observed: matches.length, expected: 0 });
    expect(matches).toEqual([]);
  });
});
