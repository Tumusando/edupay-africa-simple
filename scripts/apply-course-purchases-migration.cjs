const fs = require("fs");
const { neon } = require("@neondatabase/serverless");

const line = fs
  .readFileSync(".env.local", "utf8")
  .split(/\r?\n/)
  .find((entry) => entry.startsWith("DATABASE_URL="));

if (!line) throw new Error("DATABASE_URL is not configured");

const sql = neon(line.slice("DATABASE_URL=".length).trim());
const statements = fs
  .readFileSync("db/migrations/002_create_course_purchases.sql", "utf8")
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

Promise.all(statements.map((statement) => sql.query(`${statement};`)))
  .then(() => sql.query("SELECT to_regclass('public.course_purchases') AS table_name"))
  .then((rows) => {
    if (rows[0]?.table_name !== "course_purchases") throw new Error("course_purchases table was not created");
    console.log("Course purchase migration applied and verified.");
  })
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exit(1);
  });
