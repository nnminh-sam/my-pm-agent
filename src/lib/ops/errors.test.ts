import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { evidence } from "../../../test/support/kaneki-evidence.mjs";
import { ConflictError, NotFoundError, PrReferenceError } from "../repo";
import { StorageError } from "../storage-error";
import { neonDb } from "../db";
import { httpError } from "./errors";

describe("httpError", () => {
  it("TC-5: maps each thrown type to its status and code", () => {
    const zodError = (() => {
      const result = z.object({ hours: z.number().positive() }).safeParse({ hours: -1 });
      return result.success ? undefined : result.error;
    })()!;
    const zod = httpError(zodError);
    evidence("TC-5.a1", { observed: zod.status, expected: 400 });
    expect(zod).toEqual({ status: 400, error: "invalid_input", message: z.prettifyError(zodError) });

    const notFound = httpError(new NotFoundError("No task X"));
    evidence("TC-5.a2", { observed: notFound.status, expected: 404 });
    expect(notFound).toEqual({ status: 404, error: "not_found", message: "No task X" });

    const conflict = httpError(new ConflictError("changed"));
    evidence("TC-5.a3", { observed: conflict.status, expected: 409 });
    expect(conflict).toEqual({ status: 409, error: "conflict", message: "changed" });
    expect(notFound.status).not.toBe(409);

    const pr = httpError(new PrReferenceError("not linked"));
    evidence("TC-5.a4", { observed: pr.status, expected: 400 });
    expect(pr).toEqual({ status: 400, error: "invalid_input", message: "not linked" });

    const storage = httpError(new StorageError("DATABASE_URL is not set"));
    evidence("TC-5.a5", { observed: storage.status, expected: 500 });
    expect(storage).toEqual({ status: 500, error: "internal_error", message: "Internal error." });
    expect(JSON.stringify(storage)).not.toContain("DATABASE_URL");

    const plain = httpError(new Error("Comment body is empty"));
    evidence("TC-5.a6", { observed: plain.status, expected: 400 });
    expect(plain).toEqual({ status: 400, error: "invalid_input", message: "Comment body is empty" });

    class Custom extends Error {}
    const others = [new TypeError("t"), new RangeError("r"), new Custom("c")].map((e) => httpError(e));
    evidence("TC-5.a7", { observed: others.map((o) => o.status), expected: [500, 500, 500] });
    for (const other of others) expect(other).toEqual({ status: 500, error: "internal_error", message: "Internal error." });
  });

  it("TC-6: system errors with a code and non-object throws map to 500, plain objects pass the guard", async () => {
    const enoent = await readFile(path.join(tmpdir(), "my-pm-no-such-file-0123456789")).catch((e: unknown) => e);
    expect((enoent as Error).constructor).toBe(Error);
    expect((enoent as NodeJS.ErrnoException).code).toBe("ENOENT");
    evidence("TC-6.a1", { observed: httpError(enoent).status, expected: 500 });
    expect(httpError(enoent)).toMatchObject({ status: 500, error: "internal_error" });

    evidence("TC-6.a2", { observed: httpError(new Error("no code")).status, expected: 400 });
    expect(httpError(new Error("no code")).status).toBe(400);

    const nonObjects = [undefined, null, "x"].map((value) => httpError(value));
    evidence("TC-6.a3", { observed: nonObjects.map((o) => o.error), expected: ["internal_error", "internal_error", "internal_error"] });
    for (const mapped of nonObjects) expect(mapped).toMatchObject({ status: 500, error: "internal_error" });

    evidence("TC-6.a4", { observed: httpError(new Error("x")).status, expected: 400 });
    expect(httpError(new Error("x"))).toEqual({ status: 400, error: "invalid_input", message: "x" });
  });
});

describe("malformed DATABASE_URL", () => {
  it("is a StorageError that maps to 500 and leaks no credential", () => {
    const url = "postgres://user:s3cretPassw0rd@ho st:5432/db name";
    let thrown: unknown;
    try {
      neonDb(url);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(StorageError);
    expect((thrown as Error).message).not.toContain("s3cretPassw0rd");
    const mapped = httpError(thrown);
    expect(mapped).toEqual({ status: 500, error: "internal_error", message: "Internal error." });
    expect(JSON.stringify(mapped)).not.toContain("s3cretPassw0rd");
  });
});
