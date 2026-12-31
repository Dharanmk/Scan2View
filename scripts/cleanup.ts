import { getDb } from "@/lib/db/client";
import { runCleanup } from "@/lib/files/cleanup";
import { loadEnvFiles } from "@/lib/load-env-files";

async function main() {
  loadEnvFiles();
  try {
    const { drafts, files, unusedCopies } = await runCleanup();
    console.log(`Drafts: ${drafts.deleted} deleted, ${drafts.failed} failed`);
    console.log(`Files:  ${files.deleted} deleted, ${files.failed} failed`);
    console.log(`Unused copies: ${unusedCopies.deleted} deleted, ${unusedCopies.failed} failed`);
    if (drafts.failed + files.failed + unusedCopies.failed > 0) process.exitCode = 1;
  } finally {
    await getDb().$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
