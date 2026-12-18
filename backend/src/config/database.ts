import mysql from 'mysql2/promise'
import 'dotenv/config'

const databaseConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  queueLimit: 100,
}

const db = mysql.createPool({
  ...databaseConfig,
  connectionLimit: 3,
})

export const notesDb = mysql.createPool({
  ...databaseConfig,
  connectionLimit: 7,
})

export default db
