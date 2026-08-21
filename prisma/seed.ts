/**
 * Optional demo seed: runs the full pipeline once against the bundled
 * sample page + sample SRS so the History page has something to show
 * immediately after setup. Requires ANTHROPIC_API_KEY and a running dev
 * server (Playwright loads http://localhost:3000/sample-page.html).
 */
import { runPipeline } from "../lib/pipeline";
import { SAMPLE_SRS } from "../lib/sampleData";

const PORT = process.env.PORT ?? "3000";

async function main() {
  const targetUrl = `http://localhost:${PORT}/sample-page.html`;
  console.log(`Seeding a demo run against ${targetUrl} ...`);
  console.log("(Make sure `pnpm dev` is running in another terminal first.)");

  await runPipeline({ targetUrl, srsText: SAMPLE_SRS }, (event) => {
    if (event.type === "log") console.log(`  ${event.message}`);
    if (event.type === "stage") console.log(`[${event.stage}] ${event.status}`);
    if (event.type === "error") console.error(`ERROR (${event.stage}): ${event.message}`);
    if (event.type === "done") console.log(`Done. Run id: ${event.run.id}`);
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => process.exit(0));
