import { NewProject, createProject } from "../repo";
import { defineOp, WRITE } from "./define";
import { projectRow } from "./views";

export const createProjectOp = defineOp({
  name: "create_project",
  title: "Create project",
  description:
    "Create a project: the top level that groups milestones. It needs a short unique code (2–6 letters/digits, e.g. PMA) that prefixes its milestone and task codes; propose one from the title. Its priority and deadline are inherited by its milestones and tasks. Plan its milestones afterwards with the breakdown_project prompt.",
  input: NewProject,
  annotations: WRITE,
  handler: async (input) => projectRow(await createProject(input)),
});
