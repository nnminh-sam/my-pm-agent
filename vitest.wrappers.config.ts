import { defineConfig } from "vitest/config";

// Wrapper tests only (test/wrappers/*.wrap.ts). The default vitest.config.mts never collects them: `.wrap.ts` does
// not match vitest's default include, so `npm test` cannot start a wrapper that itself runs `npm test`.
export default defineConfig({
  test: {
    include: ["test/wrappers/*.wrap.ts"],
    // The TC-12 wrapper runs typecheck, lint, the whole suite (twice at most) and a production build.
    testTimeout: 30 * 60_000,
    hookTimeout: 60_000,
  },
});
