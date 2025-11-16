import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL || "postgres://postgres:admin@localhost:5432/school_dismissal";

// Sample counties data - you can modify this list
const counties = [
  {
    name: "Fairfax County",
    state: "VA",
    contactEmail: "admin@fairfaxcounty.gov",
    contactPhone: "(703) 324-8000"
  },
  {
    name: "Loudoun County",
    state: "VA",
    contactEmail: "admin@loudoun.gov",
    contactPhone: "(703) 777-0100"
  },
  {
    name: "Prince William County",
    state: "VA",
    contactEmail: "admin@pwcgov.org",
    contactPhone: "(703) 792-6000"
  },
  {
    name: "Arlington County",
    state: "VA",
    contactEmail: "admin@arlingtonva.us",
    contactPhone: "(703) 228-3000"
  },
  {
    name: "Montgomery County",
    state: "MD",
    contactEmail: "admin@montgomerycountymd.gov",
    contactPhone: "(240) 777-0311"
  }
];

async function addCounties() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log("Connected to database");

    for (const county of counties) {
      const result = await client.query(
        `INSERT INTO counties (name, state, contact_email, contact_phone, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT DO NOTHING
         RETURNING id, name`,
        [county.name, county.state, county.contactEmail, county.contactPhone]
      );

      if (result.rows.length > 0) {
        console.log(`✓ Added county: ${result.rows[0].name} (ID: ${result.rows[0].id})`);
      } else {
        console.log(`- County already exists: ${county.name}`);
      }
    }

    console.log("\n✓ All counties processed successfully");

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error adding counties:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

addCounties();
