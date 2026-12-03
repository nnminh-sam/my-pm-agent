import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { OPS } from "@/lib/ops";
import { callerOf, unauthorized } from "../caller";

// GET /api/v1/ops → 200 { result: [{ name, title, description, annotations, input_schema }] } in registry order.
// input_schema is the JSON Schema the MCP server shows for the same tool.
let listing: unknown[] | undefined;

function describeOps() {
  listing ??= OPS.map((op) => ({
    name: op.name,
    title: op.title,
    description: op.description,
    annotations: op.annotations,
    input_schema: z.toJSONSchema(op.input, { io: "input", target: "draft-2020-12" }),
  }));
  return listing;
}

export async function GET(request: NextRequest) {
  if (!(await callerOf(request))) return unauthorized();
  return NextResponse.json({ result: describeOps() }, { headers: { "Cache-Control": "no-store" } });
}

export const dynamic = "force-dynamic";
