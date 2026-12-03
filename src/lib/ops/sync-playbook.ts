import { z } from "zod";
import { syncPlaybook } from "../repo";
import { defineOp, WRITE } from "./define";

export const syncPlaybookOp = defineOp({
  name: "sync_playbook",
  title: "Store playbook version",
  description:
    "Store a compiled playbook (a project's playbook merged with its layers, as pm-flow builds it) as a new version. Sending the same content again changes nothing; changed content needs a new version number. pm-flow normally calls POST /api/playbooks instead.",
  input: z.object({
    playbook: z
      .record(z.string(), z.unknown())
      .describe("{ name, version, layers, software, principles, environments, checks, detectors, rules } (src/lib/playbook.ts)."),
  }),
  annotations: { ...WRITE, idempotentHint: true },
  handler: async ({ playbook }) => {
    const { version, created } = await syncPlaybook(playbook);
    return { ref: version.ref, hash: version.hash, synced_at: version.synced_at, created };
  },
});
