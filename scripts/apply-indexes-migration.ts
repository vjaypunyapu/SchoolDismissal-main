import pg from "pg";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATABASE_URL = process.env.DATABASE_URL || "postgres://postgres:admin@localhost:5432/school_dismissal";

async function applyMigration() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log("Connected to database");
    console.log("Applying indexes migration...");
    console.log("This may take a few minutes depending on table sizes.");

    const sql = fs.readFileSync(path.join(__dirname, "../migrations/0005_add_performance_indexes.sql"), "utf8");

    await client.query(sql);

    console.log("✅ Indexes migration completed successfully!");
    console.log("Performance improvements:");
    console.log("  - Faster school_id filtering (multi-tenant isolation)");
    console.log("  - Optimized JOIN operations");
    console.log("  - Improved time-based queries");
    console.log("  - Better analytics performance");

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error applying migration:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

applyMigration();
