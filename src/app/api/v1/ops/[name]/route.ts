import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/auth/http";
import { getOp } from "@/lib/ops";
import { TextResult } from "@/lib/ops/define";
import { httpError } from "@/lib/ops/errors";
import { callerOf, unauthorized } from "../../caller";

// POST /api/v1/ops/:name with the op's input as a JSON object ({} when it takes none) → 200 { result }.
// Errors: 400 invalid_input, 401 unauthorized, 404 not_found, 409 conflict, 500 internal_error.
export async function POST(request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  // Authenticate before the name lookup: the proxy matcher skips paths that end in an image extension.
  const author = await callerOf(request);
  if (!author) return unauthorized();

  const { name } = await params;
  const op = getOp(name);
  if (!op) return jsonError(404, "not_found", `Unknown operation ${name}. GET /api/v1/ops lists them.`);

  // Requiring application/json also means a cross-site form can't post here without a CORS preflight.
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonError(400, "invalid_input", "Send the op's input as a JSON body (Content-Type: application/json).");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid_input", "The body isn't valid JSON.");
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return jsonError(400, "invalid_input", "Send the op's input as a JSON object ({} when it takes none).");
  }
  const parsed = op.input.safeParse(body);
  if (!parsed.success) return jsonError(400, "invalid_input", z.prettifyError(parsed.error));

  try {
    const result = await op.handler(parsed.data, { author });
    return NextResponse.json({ result: result instanceof TextResult ? result.text : result }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const mapped = httpError(err);
    if (mapped.status >= 500) console.error(`Op ${name} failed: ${err instanceof Error ? `${err.name}: ${err.message}` : typeof err}`);
    return jsonError(mapped.status, mapped.error, mapped.message);
  }
}

export const dynamic = "force-dynamic";
