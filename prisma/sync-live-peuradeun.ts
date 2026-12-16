import { prisma } from "../src/lib/prisma";
import { runUpstreamSync } from "../src/lib/upstream-sync";

async function main() {
  const modeArg = process.argv.includes("--full") ? "FULL" : "INCREMENTAL";
  console.log(`[sync-live] Starting upstream sync (${modeArg}) without bulk PDF downloads...`);
  const result = await runUpstreamSync(modeArg);
  console.log("[sync-live] Result:", JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
}

main()
  .catch((err) => {
    console.error("[sync-live] Fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
