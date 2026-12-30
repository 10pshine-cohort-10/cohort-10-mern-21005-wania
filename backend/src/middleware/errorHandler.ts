import { ErrorRequestHandler } from 'express'
import logger from '../config/logger'

const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  logger.error(error, 'An unexpected error occurred')

  res.status(500).json({
    message: 'Internal server error',
  })
}

export default errorHandler