/** Writes `_docs/flags/FLAG_INVENTORY.json` and `.md` from the Clinic flag registry (no secrets, no network). */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildInventory, renderInventoryMarkdown } from "../apps/api/src/feature-flags/flag-inventory";

const dir = join(__dirname, "..", "_docs", "flags");
mkdirSync(dir, { recursive: true });
const inv = buildInventory();
writeFileSync(join(dir, "FLAG_INVENTORY.json"), JSON.stringify(inv, null, 2) + "\n");
writeFileSync(join(dir, "FLAG_INVENTORY.md"), renderInventoryMarkdown(inv));
console.log(JSON.stringify(inv.counts, null, 2));
