import mysql from 'mysql2/promise'
import { readFileSync } from 'node:fs'
import 'dotenv/config'

const notesDb = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 1,
  queueLimit: 20,
  serverPublicKey: readFileSync(
    process.env.DB_PUBLIC_KEY_PATH!,
    'utf8',
  ),
})

export default notesDb