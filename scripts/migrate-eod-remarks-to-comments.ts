/**
 * One-off: EOD "Remarks" becomes a multi-select tag field, and the old free-text
 * remarks move to a new "Comments" column.
 *
 *   eod_tracker_row.remarks (text)  ->  eod_tracker_row.comments (text)
 *   new eod_tracker_row.remarks_json (JSON string[], default '[]')
 *
 * Idempotent: safe to re-run. Run with `npm run db:migrate-eod-remarks`.
 */
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { resolveDatabaseUrl } from "../src/lib/resolve-database-url";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const sql = neon(resolveDatabaseUrl());

  await sql`ALTER TABLE "eod_tracker_row" ADD COLUMN IF NOT EXISTS "comments" text DEFAULT '' NOT NULL`;
  await sql`ALTER TABLE "eod_tracker_row" ADD COLUMN IF NOT EXISTS "remarks_json" text DEFAULT '[]' NOT NULL`;

  const hasOld = await sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'eod_tracker_row' AND column_name = 'remarks'
  `;
  if (hasOld.length > 0) {
    // Copy + drop in one transaction so remarks text is never lost.
    const [copied] = await sql.transaction([
      sql`UPDATE "eod_tracker_row" SET "comments" = "remarks" WHERE "comments" = '' AND "remarks" <> '' RETURNING id`,
      sql`ALTER TABLE "eod_tracker_row" DROP COLUMN "remarks"`,
    ]);
    console.log(`Moved remarks -> comments for ${copied.length} row(s); dropped old remarks column.`);
  } else {
    console.log("Old remarks column already gone; nothing to copy.");
  }
  console.log("Done.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
