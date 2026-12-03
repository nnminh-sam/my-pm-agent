import { estimationStats } from "../estimation";
import { loadWorkspace } from "../repo";
import { defineOp, READ, noArgs } from "./define";

export const getEstimationStatsOp = defineOp({
  name: "get_estimation_stats",
  title: "Estimation stats",
  description:
    "How accurate past estimates were (actual ÷ estimate), overall and per tag, plus recent completed tasks as reference points. Read before estimating.",
  input: noArgs,
  annotations: READ,
  handler: async () => {
    const ws = await loadWorkspace();
    return { current_buffer: ws.settings.buffer, ...estimationStats(ws.tasks) };
  },
});
