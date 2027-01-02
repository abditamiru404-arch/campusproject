import dotenv from "dotenv";
import { Sequelize } from "sequelize";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// load .env reliably from backend root folder
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const dialect = "mysql";

// The application and test suites use MySQL-compatible servers only.
const options = {
  dialect,
  logging: process.env.DB_LOGGING === "true" ? console.log : false,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  pool: {
    max: 15,
    min: 2,
    acquire: 30000,
    idle: 10000,
  },
};

// Managed hosts may require TLS. Local MySQL and XAMPP use DB_SSL_MODE=DISABLED.
const sslMode = (process.env.DB_SSL_MODE || "REQUIRED").toUpperCase();
const sslOptions = {};

if (sslMode !== "DISABLED") {
  sslOptions.rejectUnauthorized = sslMode !== "REQUIRED";

  if (process.env.DB_SSL_CA) {
    const fs = await import("fs");
    sslOptions.ca = fs.readFileSync(process.env.DB_SSL_CA);
  }
  if (sslMode === "VERIFY_IDENTITY") {
    sslOptions.servername = process.env.DB_SSL_SERVER_NAME || process.env.DB_HOST;
  }
  options.dialectOptions = { ssl: sslOptions };
}

export const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  options
);

export const dbInfo = {
  dialect,
  database: process.env.DB_NAME || null,
  host: process.env.DB_HOST || null,
};

// Sequelize connects lazily. Keep this module side-effect-free: the API entry
// point and database bootstrap scripts authenticate explicitly and log the
// result once, rather than opening a second connection during model imports.
