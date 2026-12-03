import { NextResponse, type NextRequest } from "next/server";
import type { CommentAuthor } from "@/lib/types";
import { SESSION_COOKIE, authMode, authenticateRequest } from "@/lib/auth";

/**
 * Who is calling the v1 API: "agent" for an API key or PM_SECRET (and in open mode, where no credential exists),
 * "you" for a signed-in session (cookie or session JWT), null when the request must be refused. Same accept/deny
 * decision as `isAuthorized`, with a single credential lookup.
 */
export async function callerOf(request: NextRequest): Promise<CommentAuthor | null> {
  const mode = authMode();
  if (mode === "locked") return null;
  if (mode === "open") return "agent";
  const auth = await authenticateRequest({
    authorization: request.headers.get("authorization"),
    sessionCookie: request.cookies.get(SESSION_COOKIE)?.value,
  });
  if (!auth) return null;
  return auth === "agent" ? "agent" : "you";
}

/** The 401 every v1 route answers when `callerOf` is null (same body and header as /api/playbooks). */
export function unauthorized() {
  return NextResponse.json(
    { error: "unauthorized", message: "Send Authorization: Bearer <API key>." },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="pm"', "Cache-Control": "no-store" } },
  );
}
