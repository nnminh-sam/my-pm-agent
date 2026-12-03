import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GET as listRoute } from "@/app/api/v1/ops/route";
import { POST as runRoute } from "@/app/api/v1/ops/[name]/route";
import { evidence } from "../../test/support/kaneki-evidence.mjs";
import { SESSION_COOKIE, issueSession } from "./auth";
import { issueApiKey } from "./auth/api-keys";
import { OPS } from "./ops";
import * as ops from "./ops";
import * as repo from "./repo";
import { setRepository } from "./repository";
import { FileRepository } from "./repository/file";
import { StorageError } from "./storage-error";
import { FsStore } from "./store/fs";
import { getStore } from "./store/index";

// `getOp` is spied on so the auth-before-lookup order can be asserted; it still calls through.
vi.mock("@/lib/ops", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ops")>();
  return { ...actual, getOp: vi.fn(actual.getOp) };
});

/** The REST layer through the real route handlers against a temp-dir file backend (the proxy is not in front). */

const BASE = "http://localhost:3000";
const JWT_SECRET = "ops-api-test-jwt-secret-".padEnd(48, "0");
const PM_SECRET = "ops-api-test-agent-secret-0123456789";
const root = path.resolve(__dirname, "..", "..");
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "my-pm-ops-api-"));
  setRepository(new FileRepository(new FsStore(dir)));
  await repo.createProject({ title: "Ops API", code: "OPS" });
  await repo.createMilestone({ title: "First", project: "OPS" });
  await repo.createTasks([{ title: "Task one", milestone: "OPS-M1", estimate: 2 }]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(ops.getOp).mockClear();
});

afterAll(async () => {
  setRepository(undefined);
  await rm(dir, { recursive: true, force: true });
});

function openMode() {
  vi.stubEnv("JWT_SECRET", undefined);
  vi.stubEnv("PM_SECRET", undefined);
  vi.stubEnv("VERCEL", undefined);
}

function jwtMode() {
  vi.stubEnv("JWT_SECRET", JWT_SECRET);
  vi.stubEnv("PM_SECRET", PM_SECRET);
  vi.stubEnv("VERCEL", undefined);
}

function lockedMode() {
  vi.stubEnv("JWT_SECRET", undefined);
  vi.stubEnv("PM_SECRET", undefined);
  vi.stubEnv("VERCEL", "1");
}

const JSON_HEADERS = { "content-type": "application/json" };

function post(name: string, body: unknown = {}, headers: Record<string, string> = JSON_HEADERS) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return runRoute(new NextRequest(`${BASE}/api/v1/ops/${name}`, { method: "POST", headers, body: raw }), {
    params: Promise.resolve({ name }),
  });
}

function list(headers: Record<string, string> = {}) {
  return listRoute(new NextRequest(`${BASE}/api/v1/ops`, { headers }));
}

const bearer = (token: string) => ({ ...JSON_HEADERS, authorization: `Bearer ${token}` });

async function lastComment() {
  const comments = await repo.listComments("OPS-M1-T1");
  return comments[comments.length - 1];
}

describe("callers and auth", () => {
  it("TC-9: callerOf by auth mode and credential kind", async () => {
    lockedMode();
    const locked = await post("get_overview");
    evidence("TC-9.a1", { observed: locked.status, expected: 401 });
    expect(locked.status).toBe(401);

    openMode();
    const open = await post("add_comment", { id: "OPS-M1-T1", body: "from open mode" });
    expect(open.status).toBe(200);
    evidence("TC-9.a2", { observed: (await lastComment()).author, expected: "agent" });
    expect((await lastComment()).author).toBe("agent");

    jwtMode();
    const secret = await post("add_comment", { id: "OPS-M1-T1", body: "from the secret" }, bearer(PM_SECRET));
    expect(secret.status).toBe(200);
    evidence("TC-9.a3", { observed: (await lastComment()).author, expected: "agent" });
    expect((await lastComment()).author).toBe("agent");

    const session = issueSession({ id: "U1", email: "a@example.com" }).token;
    const viaBearer = await post("add_comment", { id: "OPS-M1-T1", body: "from a session JWT" }, bearer(session));
    expect(viaBearer.status).toBe(200);
    evidence("TC-9.a4", { observed: (await lastComment()).author, expected: "you" });
    expect((await lastComment()).author).toBe("you");

    const viaCookie = await post("add_comment", { id: "OPS-M1-T1", body: "from the cookie" }, { ...JSON_HEADERS, cookie: `${SESSION_COOKIE}=${session}` });
    expect(viaCookie.status).toBe(200);
    expect((await lastComment()).author).toBe("you");

    const { raw } = await issueApiKey({ label: "ops-api test" });
    const viaKey = await post("add_comment", { id: "OPS-M1-T1", body: "from an API key" }, bearer(raw));
    expect(viaKey.status).toBe(200);
    expect((await lastComment()).author).toBe("agent");

    const wrong = await post("get_overview", {}, bearer("not-the-secret"));
    evidence("TC-9.a5", { observed: wrong.status, expected: 401 });
    expect(wrong.status).toBe(401);

    const expired = issueSession({ id: "U1", email: "a@example.com" }, { now: 1000 }).token;
    const stale = await post("get_overview", {}, { ...JSON_HEADERS, cookie: `${SESSION_COOKIE}=${expired}` });
    evidence("TC-9.a6", { observed: stale.status, expected: 401 });
    expect(stale.status).toBe(401);

    lockedMode();
    const lockedList = await list();
    openMode();
    const openList = await list();
    evidence("TC-9.a7", { observed: [lockedList.status, openList.status], expected: [401, 200] });
    expect([lockedList.status, openList.status]).toEqual([401, 200]);
  });

  it("TC-42: auth runs before the op lookup", async () => {
    jwtMode();
    const unknown = await post("nope");
    evidence("TC-42.a1", { observed: [unknown.status, vi.mocked(ops.getOp).mock.calls.length], expected: [401, 0] });
    expect(unknown.status).toBe(401);
    expect(await unknown.json()).toMatchObject({ error: "unauthorized" });
    expect(ops.getOp).not.toHaveBeenCalled();

    const known = await post("get_overview");
    evidence("TC-42.a2", { observed: known.status, expected: 401 });
    expect(known.status).toBe(401);
    expect(await known.json()).toMatchObject({ error: "unauthorized" });

    evidence("TC-42.a3", { observed: known.headers.get("cache-control"), expected: "no-store" });
    expect(known.headers.get("www-authenticate")).toContain("Bearer");
    expect(known.headers.get("cache-control")).toBe("no-store");

    const missing = await post("nope", {}, bearer(PM_SECRET));
    evidence("TC-42.a4", { observed: missing.status, expected: 404 });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: "not_found" });
  });
});

describe("responses", () => {
  it("TC-10: every v1 response carries Cache-Control no-store", async () => {
    jwtMode();
    const unauthorized = await post("get_overview");
    evidence("TC-10.a1", { observed: unauthorized.headers.get("cache-control"), expected: "no-store" });
    expect(unauthorized.headers.get("cache-control")).toBe("no-store");
    expect(unauthorized.headers.get("www-authenticate")).toContain("Bearer");

    const auth = bearer(PM_SECRET);
    const responses = [
      await post("nope", {}, auth),
      await post("get_overview", "{bad", auth),
      await post("get_overview", {}, auth),
    ];
    const statuses = responses.map((r) => r.status);
    const caches = responses.map((r) => r.headers.get("cache-control"));
    evidence("TC-10.a2", { observed: { statuses, caches }, expected: { statuses: [404, 400, 200], caches: ["no-store", "no-store", "no-store"] } });
    expect(statuses).toEqual([404, 400, 200]);
    expect(caches).toEqual(["no-store", "no-store", "no-store"]);

    const listing = await list(auth);
    evidence("TC-10.a3", { observed: listing.headers.get("cache-control"), expected: "no-store" });
    expect(listing.status).toBe(200);
    expect(listing.headers.get("cache-control")).toBe("no-store");
  });

  it("TC-11: input rules HTTP clients cannot send, and the op listing", async () => {
    openMode();
    const noType = await post("get_overview", {}, {});
    evidence("TC-11.a1", { observed: noType.status, expected: 400 });
    expect(noType.status).toBe(400);
    expect(await noType.json()).toMatchObject({ error: "invalid_input" });

    const res = await list();
    const text = await res.text();
    const { result } = JSON.parse(text) as { result: Record<string, unknown>[] };
    evidence("TC-11.a2", { observed: result.length, expected: 29 });
    expect(result).toHaveLength(29);
    for (const entry of result) {
      expect(Object.keys(entry).sort()).toEqual(["annotations", "description", "input_schema", "name", "title"]);
      expect(typeof entry.input_schema).toBe("object");
    }
    expect(result.map((e) => e.name)).toEqual(OPS.map((op) => op.name));
    evidence("TC-11.a3", { observed: JSON.stringify(JSON.parse(text)).length > 0, expected: true });

    const failures = OPS.filter((op) => {
      try {
        z.toJSONSchema(op.input, { io: "input", target: "draft-2020-12" });
        return false;
      } catch {
        return true;
      }
    });
    evidence("TC-11.a4", { observed: failures.length, expected: 0 });
    expect(failures).toEqual([]);
  });

  it("answers POST /api/v1/ops/:name with { result }, text for get_schedule and data for the rest", async () => {
    openMode();
    const overview = await post("get_overview");
    expect(overview.status).toBe(200);
    expect(await overview.json()).toMatchObject({ result: { task_counts: expect.any(Object) } });

    const text = (await (await post("get_schedule")).json()) as { result: unknown };
    expect(typeof text.result).toBe("string");
    const asJson = (await (await post("get_schedule", { format: "json" })).json()) as { result: unknown };
    expect(typeof asJson.result).toBe("object");
  });

  it("rejects bad bodies with 400 and maps thrown errors", async () => {
    openMode();
    for (const body of ["{bad", "", "[]", "null", '"x"', "3"]) {
      const res = await post("get_overview", body);
      expect([body, res.status]).toEqual([body, 400]);
      expect(await res.json()).toMatchObject({ error: "invalid_input" });
    }
    const form = await post("get_overview", {}, { "content-type": "application/x-www-form-urlencoded" });
    expect(form.status).toBe(400);
    const charset = await post("get_overview", {}, { "content-type": "application/json; charset=utf-8" });
    expect(charset.status).toBe(200);

    const hours = await post("log_time", { id: "OPS-M1-T1", hours: -1 });
    expect(hours.status).toBe(400);
    expect(((await hours.json()) as { message: string }).message).toContain("hours");

    const missing = await post("get_task", { id: "OPS-M1-T99" });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: "not_found" });

    const empty = await post("add_comment", { id: "OPS-M1-T1", body: "   " });
    expect(empty.status).toBe(400);
    expect(await empty.json()).toMatchObject({ error: "invalid_input", message: "Comment body is empty" });

    const playbook = await post("sync_playbook", { playbook: { name: "X" } });
    expect(playbook.status).toBe(400);
  });

  it("answers 500 with a fixed message and logs when an op fails unexpectedly", async () => {
    openMode();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.spyOn(OPS[0], "handler").mockRejectedValueOnce(new StorageError("secret path /etc/x"));
    const res = await post("get_overview");
    failing.mockRestore();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "internal_error", message: "Internal error." });
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe("storage errors", () => {
  it("TC-8: getStore() throws StorageError with the unchanged message; validation stays a plain Error", async () => {
    vi.stubEnv("VERCEL", "1");
    let thrown: unknown;
    try {
      getStore();
    } catch (err) {
      thrown = err;
    }
    evidence("TC-8.a1", { observed: thrown instanceof StorageError, expected: true });
    expect(thrown).toBeInstanceOf(StorageError);
    evidence("TC-8.a2", { observed: (thrown as Error).message === "No writable storage: set DATABASE_URL (Neon) on this deployment, then redeploy.", expected: true });
    expect((thrown as Error).message).toBe("No writable storage: set DATABASE_URL (Neon) on this deployment, then redeploy.");

    let plain: unknown;
    try {
      await repo.addComment("OPS-M1-T1", "  ", "agent");
    } catch (err) {
      plain = err;
    }
    evidence("TC-8.a3", { observed: plain instanceof StorageError, expected: false });
    expect(plain).toBeInstanceOf(Error);
    expect(plain).not.toBeInstanceOf(StorageError);

    const diff = spawnSync("git", ["diff", "--numstat", "HEAD", "--", "migrations"], { cwd: root, encoding: "utf8" });
    expect(diff.status).toBe(0);
    const changed = diff.stdout.trim() ? diff.stdout.trim().split("\n").length : 0;
    evidence("TC-8.a4", { observed: changed, expected: 0 });
    expect(changed).toBe(0);
  });

  it("TC-44: all 12 throw sites throw StorageError with their message text", () => {
    const sites: [string, string, string][] = [
      ["TC-44.a1", "src/lib/db.ts", "DATABASE_URL is not set"],
      ["TC-44.a2", "src/lib/db.ts", "DATABASE_URL_UNPOOLED is not set"],
      ["TC-44.a3", "src/lib/store/index.ts", "No writable storage: set DATABASE_URL (Neon) on this deployment, then redeploy."],
      ["TC-44.a4", "src/lib/store/fs.ts", "Invalid path: ${rel}"],
      ["TC-44.a5", "src/lib/repository/file.ts", "No ${dir.slice(0, -1)} with id ${parentId}"],
      ["TC-44.a6", "src/lib/repository/file.ts", "${dir}/${entity.id}.md already exists"],
      ["TC-44.a7", "src/lib/repository/file.ts", "its ids don't match its path"],
      ["TC-44.a8", "src/lib/repository/file.ts", "No task with id ${valid.task_id}"],
      ["TC-44.a9", "src/lib/repository/file.ts", "${commentPath(valid.task_id, valid.id)} already exists"],
      ["TC-44.a10", "src/lib/repository/file.ts", "its key ${snapshot.key} doesn't match its file name"],
      ["TC-44.a11", "src/lib/repository/file.ts", "Could not allocate a new ${PREFIX[dir]} id"],
      ["TC-44.a12", "src/lib/repository/postgres.ts", "No ${PARENT[kind].slice(0, -1)} with id ${parentId}"],
    ];
    let plainThrows = 0;
    for (const [check, file, message] of sites) {
      const lines = readFileSync(path.join(root, file), "utf8").split("\n").filter((l) => l.includes(message));
      expect(lines, `${file}: ${message}`).toHaveLength(1);
      const isStorage = lines[0].includes("throw new StorageError(");
      if (lines[0].includes("throw new Error(")) plainThrows++;
      evidence(check, { observed: isStorage, expected: true });
      expect(isStorage).toBe(true);
    }
    evidence("TC-44.a13", { observed: plainThrows, expected: 0 });
    expect(plainThrows).toBe(0);
  });
});
