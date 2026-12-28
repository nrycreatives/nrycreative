import { defineConfig } from "@neon/config/v1";

// Seeded by `neon config init --from-branch` from production.
// The AI Gateway is not readable from a branch (always available, credential-gated), so add
// `aiGateway: true` if the policy should declare it.
export default defineConfig({
  preview: {
    realtime: true,
  },
  buckets: {
    projectimages: { access: "public_read" },
  },
  functions: {
    projects: {
      name: "Project storage",
      source: "src/project-storage/index.js",
      env: {
        FIREBASE_PROJECT_ID: "portfolio-4c7f6",
        FIREBASE_ADMIN_UIDS: {
          value: process.env.FIREBASE_ADMIN_UIDS,
          required: true,
        },
      },
    },
  },
});
