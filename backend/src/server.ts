import 'dotenv/config'
import './config/jwtConfig'
import express from 'express'
import db from './config/database'
import notesDb from './config/notesDatabase'
import authRoutes from './routes/authRoutes'
import noteRoutes from './routes/noteRoutes'

const app = express()
const PORT = Number(process.env.PORT) || 5000

app.use(express.json())

app.use('/api/auth', authRoutes)
app.use('/api/notes', noteRoutes)

app.get('/api/health', (req, res) => {
  res.json({ message: 'Backend is running' })
})

const startServer = async () => {
  try {
    const authConnection = await db.getConnection()
    authConnection.release()

    const notesConnection = await notesDb.getConnection()
    notesConnection.release()

    console.log('MySQL database connections established successfully')

    app.listen(PORT, () => {
      console.log(`Server is running on http://localhost:${PORT}`)
    })
  } catch (error) {
    console.error('MySQL connection failed:', error)
    process.exit(1)
  }
}

startServer()