import mysql from 'mysql2/promise'
import 'dotenv/config'

const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
}

const db = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 50,
})

export const cleanupDb = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 2,
  queueLimit: 50,
})

export const failureDb = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 2,
  queueLimit: 20,
})

export default db
