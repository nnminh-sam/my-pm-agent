import { z } from "zod";
import { ConflictError, NotFoundError, PrReferenceError } from "../repo";
import { StorageError } from "../storage-error";

export type HttpError = { status: number; error: string; message: string };

const INTERNAL: HttpError = { status: 500, error: "internal_error", message: "Internal error." };

/**
 * Maps what an op threw to an HTTP error. Caller mistakes are 4xx; everything unexpected, including storage
 * failures and Node system errors, is a 500 with a fixed message so no driver or environment text leaks.
 * A plain `Error` (what repo.ts validation throws) is client input only when it has no `code` (system errors do).
 */
export function httpError(err: unknown): HttpError {
  if (err instanceof z.ZodError) return { status: 400, error: "invalid_input", message: z.prettifyError(err) };
  if (err instanceof NotFoundError) return { status: 404, error: "not_found", message: err.message };
  if (err instanceof ConflictError) return { status: 409, error: "conflict", message: err.message };
  if (err instanceof PrReferenceError) return { status: 400, error: "invalid_input", message: err.message };
  if (err instanceof StorageError) return INTERNAL;
  if (err !== null && typeof err === "object" && err.constructor === Error && !("code" in err)) {
    return { status: 400, error: "invalid_input", message: (err as Error).message };
  }
  return INTERNAL;
}
