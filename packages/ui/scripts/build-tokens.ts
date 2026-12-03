import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { buildTokensCss } from "../src/tokens";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../tokens.css");
writeFileSync(out, buildTokensCss());
console.log(`✓ wrote ${out}`);
