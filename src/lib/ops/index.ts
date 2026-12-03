import { getOverviewOp } from "./get-overview";
import { listTasksOp } from "./list-tasks";
import { getTaskOp } from "./get-task";
import { createTasksOp } from "./create-tasks";
import { updateTaskOp } from "./update-task";
import { addCommentOp } from "./add-comment";
import { logTimeOp } from "./log-time";
import { reorderTasksOp } from "./reorder-tasks";
import { listMilestonesOp } from "./list-milestones";
import { getMilestoneOp } from "./get-milestone";
import { createMilestoneOp } from "./create-milestone";
import { updateMilestoneOp } from "./update-milestone";
import { listProjectsOp } from "./list-projects";
import { getProjectOp } from "./get-project";
import { createProjectOp } from "./create-project";
import { updateProjectOp } from "./update-project";
import { getNextOp } from "./get-next";
import { getLifecycleOp } from "./get-lifecycle";
import { passCheckOp } from "./pass-check";
import { failCheckOp } from "./fail-check";
import { waiveCheckOp } from "./waive-check";
import { reopenCheckOp } from "./reopen-check";
import { advanceStageOp } from "./advance-stage";
import { recordDeploymentOp } from "./record-deployment";
import { setPlaybookVersionOp } from "./set-playbook-version";
import { syncPlaybookOp } from "./sync-playbook";
import { getScheduleOp } from "./get-schedule";
import { getEstimationStatsOp } from "./get-estimation-stats";
import { updateSettingsOp } from "./update-settings";
import type { Op } from "./define";

/** Every operation, in the order the MCP server lists its tools. */
export const OPS: readonly Op[] = [
  getOverviewOp,
  listTasksOp,
  getTaskOp,
  createTasksOp,
  updateTaskOp,
  addCommentOp,
  logTimeOp,
  reorderTasksOp,
  listMilestonesOp,
  getMilestoneOp,
  createMilestoneOp,
  updateMilestoneOp,
  listProjectsOp,
  getProjectOp,
  createProjectOp,
  updateProjectOp,
  getNextOp,
  getLifecycleOp,
  passCheckOp,
  failCheckOp,
  waiveCheckOp,
  reopenCheckOp,
  advanceStageOp,
  recordDeploymentOp,
  setPlaybookVersionOp,
  syncPlaybookOp,
  getScheduleOp,
  getEstimationStatsOp,
  updateSettingsOp,
];
const byName = new Map<string, Op>(OPS.map((op) => [op.name, op]));
export function getOp(name: string): Op | undefined {
  return byName.get(name);
}
