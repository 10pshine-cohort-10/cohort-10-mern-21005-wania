import 'dotenv/config'
import './config/jwtConfig'
import express from 'express'
import db from './config/database'
import authRoutes from './routes/authRoutes'
import notesRoutes from './routes/notesRoutes'
import { startReservationCleanup } from './services/reservationCleanupService'

const app = express()
const PORT = Number(process.env.PORT) || 5000

app.use(express.json())
app.use('/api/auth', authRoutes)
app.use('/api/notes', notesRoutes)

app.get('/api/health', async (_req, res) => {
  try {
    await db.execute('SELECT 1 FROM notes LIMIT 1')

    return res.status(200).json({
      message: 'Backend is running',
    })
  } catch {
    return res.status(503).json({
      message: 'Database or notes table is not ready',
    })
  }
})

db.getConnection()
  .then((connection) => {
    console.log('MySQL database connected successfully')
    connection.release()
  })
  .catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : String(error)

    console.error('MySQL connection failed:', message)
  })

startReservationCleanup()

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`)
})
