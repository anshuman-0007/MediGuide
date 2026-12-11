// ============================================================
// MediGuide - MySQL Database Connection Pool (mysql2/promise)
// ============================================================

const mysql = require("mysql2/promise");
require("dotenv").config();

// Enable TLS/SSL when DB_SSL=true or when connecting to TiDB Cloud
const useSsl =
    process.env.DB_SSL === "true" ||
    (process.env.DB_HOST || "").includes("tidbcloud.com");

const sslConfig = useSsl
    ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: false } }
    : {};

// Create a reusable MySQL connection pool
const pool = mysql.createPool({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "mediguide",
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true, // Return DATE columns cleanly as 'YYYY-MM-DD' strings
    ...sslConfig
});

module.exports = pool;
