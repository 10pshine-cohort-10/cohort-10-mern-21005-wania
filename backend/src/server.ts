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

// Health check: confirms that the backend is running
app.get('/api/health', (_req, res) => {
  return res.status(200).json({
    message: 'Backend is running',
  })
})

// Check the database connection when the server starts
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
