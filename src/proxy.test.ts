import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { evidence } from "../test/support/kaneki-evidence.mjs";
import { proxy } from "./proxy";

const BASE = "http://localhost:3000";

afterEach(() => vi.unstubAllEnvs());

function jwtMode() {
  vi.stubEnv("JWT_SECRET", "proxy-test-jwt-secret-".padEnd(48, "0"));
  vi.stubEnv("PM_SECRET", undefined);
  vi.stubEnv("VERCEL", undefined);
}

function lockedMode() {
  vi.stubEnv("JWT_SECRET", undefined);
  vi.stubEnv("PM_SECRET", undefined);
  vi.stubEnv("VERCEL", "1");
}

describe("proxy deny()", () => {
  it("TC-41: the /api/* 401 is never cached; the page redirect is unchanged", async () => {
    jwtMode();
    const api = await proxy(new NextRequest(`${BASE}/api/v1/ops`, { method: "POST" }));
    evidence("TC-41.a1", { observed: api.headers.get("cache-control"), expected: "no-store" });
    expect(api.status).toBe(401);
    expect(api.headers.get("cache-control")).toBe("no-store");

    const body = (await api.json()) as { error: string };
    evidence("TC-41.a2", { observed: body.error, expected: "unauthorized" });
    expect(api.headers.get("www-authenticate")).toBe('Bearer realm="pm"');
    expect(body.error).toBe("unauthorized");

    lockedMode();
    const locked = await proxy(new NextRequest(`${BASE}/api/v1/ops`, { method: "POST" }));
    evidence("TC-41.a3", { observed: locked.headers.get("cache-control"), expected: "no-store" });
    expect(locked.status).toBe(401);
    expect(locked.headers.get("cache-control")).toBe("no-store");

    jwtMode();
    const page = await proxy(new NextRequest(`${BASE}/backlog`));
    evidence("TC-41.a4", { observed: page.status, expected: 307 });
    expect(page.status).toBe(307);
    expect(new URL(page.headers.get("location")!).pathname).toBe("/login");
  });
});
