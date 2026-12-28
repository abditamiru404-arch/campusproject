//om ganeshay namah 🙏
import dotenv from "dotenv";
import { Sequelize } from "sequelize";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// load .env reliably from backend root folder
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const dialect = (process.env.DB_DIALECT || "mysql").toLowerCase();
const isSqlite = dialect === "sqlite";

/**
 * Connection options are dialect-aware.
 *
 * `mysql` (default, production): host / port / credentials / pool from `.env`.
 * `sqlite`  (development & tests): a single file on disk (or ":memory:"), no
 *           server, no credentials — see `src/database/initDevDb.js` for
 *           creating the schema and the demo accounts.
 */
const options = {
  dialect,
  logging: process.env.DB_LOGGING === "true" ? console.log : false,
};

if (isSqlite) {
  options.storage = process.env.DB_STORAGE || path.resolve(__dirname, "../../dev.sqlite");
  // SQLite does not support connection pooling, and a large pool forces
  // "SQLITE_BUSY" errors when several queries run at once.
  options.pool = { max: 1, min: 0, idle: 10000 };
  // Keep FK enforcement on so development catches the same mistakes MySQL would.
  options.dialectOptions = { foreignKeys: true };
} else {
  options.host = process.env.DB_HOST;
  options.port = process.env.DB_PORT;
  options.pool = {
    max: 15,
    min: 2,
    acquire: 30000,
    idle: 10000,
  };
}

export const sequelize = isSqlite
  ? new Sequelize(options)
  : new Sequelize(
      process.env.DB_NAME,
      process.env.DB_USER,
      process.env.DB_PASSWORD,
      options
    );

export const dbInfo = {
  dialect,
  isSqlite,
  storage: options.storage || null,
  database: process.env.DB_NAME || null,
  host: process.env.DB_HOST || null,
};

if (isSqlite) {
  console.log(`Database Dialect: sqlite (${options.storage})`);
} else {
  console.log("Database Host:", process.env.DB_HOST);
  console.log("Database Name:", process.env.DB_NAME);
  console.log("Database Dialect:", dialect);
}

try {
  await sequelize.authenticate();
  console.log(" Database connected successfully!");
} catch (error) {
  console.error(" Database connection failed:", error.message);
  if (isSqlite) {
    console.error(
      "Hint: run `npm run db:sqlite` to create the SQLite database and the demo accounts."
    );
  }
}
