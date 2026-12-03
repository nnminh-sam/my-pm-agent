import { z } from "zod";
import { addComment } from "../repo";
import { defineOp, WRITE } from "./define";

export const addCommentOp = defineOp({
  name: "add_comment",
  title: "Add a task comment",
  description:
    "Append a plain-text note to a task (any project). Use it for progress, findings or hand-off notes; it is stored as written, never edited. Not markdown, and my_pm never resolves references in it (a PR link or task code stays text). Comments are append-only over MCP (the user can delete them in the web UI); get_task returns them. Returns the created comment (author is agent). Max 10000 characters.",
  input: z.object({
    id: z.string().describe("Task code, e.g. PMA-M1-T3 (or its id)."),
    body: z.string().describe("The note, plain text."),
  }),
  annotations: WRITE,
  handler: async ({ id, body }, ctx) => await addComment(id, body, ctx.author),
});
