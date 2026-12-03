import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import YAML from "yaml";
import { z } from "zod";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { evidence } from "../../../test/support/kaneki-evidence.mjs";
import { setRepository } from "../repository";
import { FileRepository } from "../repository/file";
import { FsStore } from "../store/fs";
import { registerPmServer } from "./server";

/**
 * Golden record of the MCP surface: every tool's name, title, description, annotations and input JSON Schema, and
 * the output of each tool over one fixed scenario (writes, then reads, then error cases). The refactor that moves the
 * tools into the ops registry must leave this file byte-unchanged.
 *
 * Determinism: the clock is faked and advanced one minute before every call (`step`), so every write gets a distinct
 * `created_at`; the timezone is pinned by a stored setting; UUIDs are replaced by `<uuid-n>` in first-seen order.
 */

type Handler = (args: Record<string, unknown>) => Promise<{ isError?: boolean; content: { text: string }[] }>;
type Registered = { config: { title: string; description: string; annotations: unknown; inputSchema: z.ZodType }; handler: Handler };

const T0 = Date.parse("2026-12-07T08:00:00.000Z"); // a Monday, 08:00 UTC
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

let now = T0;
const tick = () => vi.setSystemTime((now += 60_000));

/** sha256 of src/lib/mcp/__snapshots__/mcp-golden.json as recorded before any op code moved. */
const PRE_REWIRE_SNAPSHOT_SHA256 = "d73c99abea983949ff6cfd74945a415bcb634535a7b44fb7201f57a69b1ae36c";

const playbookPath = new URL("../playbooks/sdlc.yaml", import.meta.url);

/** The stored playbook pm-flow would send (same shape as lifecycle-api.test.ts). */
async function playbook(): Promise<Record<string, unknown>> {
  const sdlc = YAML.parse(await readFile(playbookPath, "utf8"));
  return {
    ...sdlc,
    name: "PMA",
    version: "1.0.0",
    software: "my_pm",
    layers: [{ name: "sdlc", version: "1.0.0" }],
    environments: [{ name: "dev", app: "localhost:3000" }, { name: "prod" }],
    rules: { project: 2, layers: 9 },
  };
}

/** Runs the fixed scenario once in a fresh temp dir and returns the normalised recording. */
async function record(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "my-pm-golden-"));
  const tools = new Map<string, Registered>();
  const prompts: string[] = [];
  try {
    setRepository(new FileRepository(new FsStore(dir)));
    now = T0;
    vi.setSystemTime(now);
    registerPmServer({
      registerTool: (name: string, config: never, handler: Handler) => void tools.set(name, { config, handler } as Registered),
      registerPrompt: (name: string) => void prompts.push(name),
    } as unknown as McpServer);

    const toolList = [...tools].map(([name, { config }]) => ({
      name,
      title: config.title,
      description: config.description,
      annotations: config.annotations,
      input_schema: z.toJSONSchema(config.inputSchema, { io: "input", target: "draft-2020-12" }),
    }));

    const steps: unknown[] = [];
    async function step(name: string, args: Record<string, unknown>) {
      tick();
      const tool = tools.get(name)!;
      const result = await tool.handler(tool.config.inputSchema.parse(args) as Record<string, unknown>);
      steps.push({ tool: name, args, isError: result.isError ?? false, text: result.content.map((c) => c.text).join("\n") });
    }

    // Seed and writes. The timezone is stored first, so the PM_TIMEZONE env is never consulted.
    await step("update_settings", { timezone: "UTC" });
    await step("create_project", { title: "Golden", code: "GLD" });
    await step("create_milestone", { title: "Core", project: "GLD" });
    await step("create_milestone", { title: "Later", project: "GLD" });
    await step("create_tasks", {
      tasks: [
        { title: "Design", milestone: "GLD-M1", estimate: 2 },
        { title: "Build", milestone: "GLD-M1", estimate: 3 },
      ],
    });
    await step("update_task", { id: "GLD-M1-T2", depends_on: ["GLD-M1-T1"] });
    await step("add_comment", { id: "GLD-M1-T1", body: "first note" });
    await step("add_comment", { id: "GLD-M1-T1", body: "second note" });
    await step("add_comment", { id: "GLD-M1-T1", body: "   " }); // plain Error from repo validation
    await step("log_time", { id: "GLD-M1-T1", hours: 1, note: "start" });
    await step("reorder_tasks", { ids: ["GLD-M1-T2", "GLD-M1-T1"] });
    await step("update_milestone", { id: "GLD-M2", title: "Later, renamed" });
    await step("update_project", { id: "GLD", title: "Golden project" });
    await step("sync_playbook", { playbook: await playbook() });
    await step("sync_playbook", { playbook: { name: "X" } }); // ZodError raised inside syncPlaybook
    await step("set_playbook_version", { project: "GLD", version: "PMA@1.0.0" });
    await step("get_lifecycle", { project: "GLD" });
    await step("pass_check", { milestone: "GLD-M1", check: "spec.accepted", evidence: "reviewed", by: "tester" });
    await step("fail_check", { milestone: "GLD-M2", check: "spec.accepted", evidence: "needs work" });
    await step("waive_check", { milestone: "GLD-M2", check: "design.review", reason: "not needed" });
    await step("reopen_check", { milestone: "GLD-M2", check: "spec.accepted" });
    await step("advance_stage", { milestone: "GLD-M1" });
    await step("record_deployment", { milestone: "GLD-M1", env: "dev", ref: "abc1234" });

    // Reads, including both schedule formats and a NotFoundError.
    await step("get_task", { id: "GLD-M1-T1" });
    await step("get_task", { id: "GLD-M1-T99" });
    await step("list_tasks", {});
    await step("list_tasks", { project: "GLD", include_closed: true });
    await step("get_milestone", { id: "GLD-M1" });
    await step("list_milestones", {});
    await step("get_project", { id: "GLD" });
    await step("list_projects", {});
    await step("get_next", {});
    await step("get_overview", {});
    await step("get_schedule", {});
    await step("get_schedule", { format: "json", days: 3 });
    await step("get_estimation_stats", {});

    const recording = JSON.stringify({ tools: toolList, prompts, steps }, null, 2);
    const ids = new Map<string, number>();
    return recording.replace(UUID, (id) => {
      if (!ids.has(id)) ids.set(id, ids.size + 1);
      return `<uuid-${ids.get(id)}>`;
    });
  } finally {
    setRepository(undefined);
    await rm(dir, { recursive: true, force: true });
  }
}

let savedTimezone: string | undefined;
beforeAll(() => {
  savedTimezone = process.env.PM_TIMEZONE;
  delete process.env.PM_TIMEZONE;
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterAll(() => {
  vi.useRealTimers();
  if (savedTimezone === undefined) delete process.env.PM_TIMEZONE;
  else process.env.PM_TIMEZONE = savedTimezone;
});

describe("MCP golden recording", () => {
  it("records the same output in two runs in fresh temp dirs", async () => {
    const first = await record();
    const second = await record();
    expect(second).toBe(first);
  });

  it("returns the two comments oldest first", async () => {
    const text = await record();
    const parsed = JSON.parse(text);
    const task = parsed.steps.find((s: { tool: string; args: { id?: string } }) => s.tool === "get_task" && s.args.id === "GLD-M1-T1");
    const comments = JSON.parse(task.text).comments as { body: string }[];
    expect(comments.map((c) => c.body)).toEqual(["first note", "second note"]);
  });

  it("matches the committed golden file", async () => {
    await expect(await record()).toMatchFileSnapshot("__snapshots__/mcp-golden.json");
  });
});

describe("TC-2: MCP output is byte-identical to the golden recorded before the move", () => {
  const snapshotDir = new URL("./__snapshots__/", import.meta.url);
  type Step = { tool: string; args: Record<string, unknown>; isError: boolean; text: string };

  it("TC-2: every tool matches the snapshot, errors included", async () => {
    // git diff is vacuous here (the snapshot folder is untracked), so the file is pinned by its content hash.
    const snapshotText = await readFile(new URL("mcp-golden.json", snapshotDir));
    const snapshotHash = createHash("sha256").update(snapshotText).digest("hex");
    evidence("TC-2.a1", { observed: snapshotHash, expected: PRE_REWIRE_SNAPSHOT_SHA256 });
    expect(snapshotHash).toBe(PRE_REWIRE_SNAPSHOT_SHA256);

    const stored = JSON.parse(await readFile(new URL("mcp-golden.json", snapshotDir), "utf8"));
    const now = JSON.parse(await record());
    evidence("TC-2.a2", { observed: now.tools.length === 29 && JSON.stringify(now.tools) === JSON.stringify(stored.tools), expected: true });
    expect(now.tools).toEqual(stored.tools);
    expect(now.tools).toHaveLength(29);
    evidence("TC-2.a3", { observed: JSON.stringify(now.steps) === JSON.stringify(stored.steps), expected: true });
    expect(now.steps).toEqual(stored.steps);

    const steps = now.steps as Step[];
    const zod = steps.find((s) => s.tool === "sync_playbook" && (s.args.playbook as { name?: string }).name === "X")!;
    evidence("TC-2.a4", { observed: zod.isError && zod.text.length > 0, expected: true });
    expect(zod.isError).toBe(true);
    const missing = steps.find((s) => s.tool === "get_task" && s.args.id === "GLD-M1-T99")!;
    evidence("TC-2.a5", { observed: missing.isError, expected: true });
    expect(missing.isError).toBe(true);
    const empty = steps.find((s) => s.tool === "add_comment" && s.args.body === "   ")!;
    evidence("TC-2.a6", { observed: [empty.isError, empty.text], expected: [true, "Comment body is empty"] });
    expect(empty.text).toBe("Comment body is empty");

    const task = steps.find((s) => s.tool === "get_task" && s.args.id === "GLD-M1-T1")!;
    const comments = JSON.parse(task.text).comments as { body: string; created_at: string }[];
    const gap = Date.parse(comments[1].created_at) - Date.parse(comments[0].created_at);
    evidence("TC-2.a7", { observed: [comments.map((c) => c.body), gap], expected: [["first note", "second note"], 60_000] });
    expect(comments.map((c) => c.body)).toEqual(["first note", "second note"]);
    expect(gap).toBe(60_000);

    const overview = steps.find((s) => s.tool === "get_overview")!;
    const timezone = JSON.parse(overview.text).timezone;
    process.env.PM_TIMEZONE = "Asia/Ho_Chi_Minh";
    const exported = await record();
    delete process.env.PM_TIMEZONE;
    evidence("TC-2.a9", { observed: timezone, expected: "UTC" });
    expect(JSON.stringify(JSON.parse(exported).steps)).toBe(JSON.stringify(stored.steps));
    expect(timezone).toBe("UTC");

    const comment = steps.find((s) => s.tool === "add_comment" && s.args.body === "first note")!;
    evidence("TC-2.a10", { observed: JSON.parse(comment.text).author, expected: "agent" });
    expect(JSON.parse(comment.text).author).toBe("agent");
  });

  it("TC-2: two in-file runs record equal output", async () => {
    const first = await record();
    const second = await record();
    evidence("TC-2.a8", { observed: first === second, expected: true });
    expect(second).toBe(first);
  });
});
