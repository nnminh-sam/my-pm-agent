import { z } from "zod";
import { scheduleFor } from "../planning";
import { listComments, getTask, loadWorkspace } from "../repo";
import { taskContext } from "../mcp/task-context";
import { taskGithub } from "../mcp/task-github";
import { defineOp, READ } from "./define";
import { taskRow } from "./views";

export const getTaskOp = defineOp({
  name: "get_task",
  title: "Get task",
  description:
    "A task's full details, including its markdown description, log and scheduled slot, plus what's needed to start on it: milestone_context (code, title, status, spec), project_context (code, title) and dependencies (code, title, status). Also comments (oldest first: id, author, created_at, body) and, when the task has PRs, pull_requests: per PR its ref, url, overview (title, body, state, GitHub milestone, reviewers with states, assignees) and sync ({sync: synced | out_of_sync | never, fetched_at, reason}, plus message and retry_after when the last attempt failed or GitHub rate-limited). Both come from stored snapshots and never call GitHub (a PR whose repo is no longer linked to a project shows no overview, reason not_linked); for the diff or review threads use `gh`.",
  input: z.object({ id: z.string().describe("Task code, e.g. PMA-M1-T3 (or its id).") }),
  annotations: READ,
  handler: async ({ id }) => {
    const [task, ws] = await Promise.all([getTask(id), loadWorkspace()]);
    const [comments, pull_requests] = await Promise.all([listComments(task.id), taskGithub(task)]);
    return {
      ...taskRow(task, ws, scheduleFor(ws)),
      created: task.created,
      completed: task.completed,
      description: task.body,
      ...taskContext(task, ws),
      pull_requests,
      comments: comments.length
        ? comments.map((c) => ({ id: c.id, author: c.author, created_at: c.created_at, body: c.body }))
        : undefined,
    };
  },
});
