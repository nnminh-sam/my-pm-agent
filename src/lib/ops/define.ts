import { z } from "zod";
import type { CommentAuthor } from "../types";

/** Who is calling: MCP always acts as the agent; REST derives it from the credential. */
export type OpContext = { author: CommentAuthor };

/** A plain-text result (the only op output that is not JSON data). */
export class TextResult {
  constructor(readonly text: string) {}
}

export const asText = (text: string) => new TextResult(text);

export type Annotations = { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean; idempotentHint?: boolean };

/** One operation: metadata, an input schema and a handler that returns data (or a `TextResult`). */
export interface Op<S extends z.ZodObject = z.ZodObject> {
  name: string;
  title: string;
  description: string;
  annotations: Annotations;
  input: S;
  handler(input: z.output<S>, ctx: OpContext): Promise<unknown>;
}

/** Types the handler from the input schema, then stores the op under the schema-agnostic `Op` type. */
export const defineOp = <S extends z.ZodObject>(op: Op<S>): Op => op as unknown as Op;

export const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

export const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

export const noArgs = z.object({});

export const milestoneArg = z.string().describe("Milestone code, e.g. PMA-M6 (or its id).");

export const checkArg = z.string().describe("Check key, e.g. spec.accepted (get_lifecycle lists them).");

export const byArg = z.string().optional().describe("Who recorded it, e.g. your name or claude.");
