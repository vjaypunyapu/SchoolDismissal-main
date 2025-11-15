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

    const sql = fs.readFileSync(path.join(__dirname, "../migrations/0003_add_school_id_to_children.sql"), "utf8");

    await client.query(sql);
    console.log("✓ Migration applied successfully");

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error applying migration:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

applyMigration();
