import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

/** Load the repo-root .env (if present) before anything reads process.env. */
const here = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(here, "../../../.env");
if (existsSync(rootEnv)) dotenv.config({ path: rootEnv, quiet: true });
// Run from the repo root so storage paths resolve the same as the web app.
const root = path.resolve(here, "../../..");
if (existsSync(path.join(root, "pnpm-workspace.yaml"))) process.chdir(root);
// The worker always processes queued jobs; never inline.
if (process.env.JOBS_INLINE === "1") process.env.JOBS_INLINE = "0";
