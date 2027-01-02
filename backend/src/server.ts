import 'dotenv/config'
import './config/jwtConfig'
import express from 'express'
import db from './config/database'
import notesDb from './config/notesDatabase'
import authRoutes from './routes/authRoutes'
import noteRoutes from './routes/noteRoutes'
import requestLogger from './middleware/requestLogger'
import logger from './config/logger'
import errorHandler from './middleware/errorHandler'

const app = express()
app.disable('x-powered-by')
const PORT = Number(process.env.PORT) || 5000

app.use(requestLogger)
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

    logger.info('MySQL database connections established successfully')

    app.listen(PORT, () => {
      logger.info(`Server is running on http://localhost:${PORT}`)
    })
  } catch (error) {
    logger.error(error, 'MySQL connection failed')
    process.exit(1)
  }
}

app.use(errorHandler)

void startServer()