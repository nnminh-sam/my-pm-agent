import { updateSettings } from "../repo";
import { SettingsPatch } from "../types";
import { defineOp, WRITE } from "./define";

export const updateSettingsOp = defineOp({
  name: "update_settings",
  title: "Update settings",
  description:
    "Change timezone, working hours per weekday (e.g. mon: [\"09:00-12:00\",\"13:00-17:00\"]), days_off, per-date overrides, estimate buffer, min_block_hours, max_task_hours or horizon_days. Only the given fields change.",
  input: SettingsPatch,
  annotations: { ...WRITE, idempotentHint: true },
  handler: async (patch) => await updateSettings(patch),
});
