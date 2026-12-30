import { ErrorRequestHandler } from 'express'
import logger from '../config/logger'

const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  let statusCode = 500
  let message = 'Internal server error'
  let errorType = 'unexpected_error'

  if (error?.type === 'entity.parse.failed') {
    statusCode = 400
    message = 'Invalid JSON request body'
    errorType = 'invalid_json'
  } else if (error?.type === 'entity.too.large') {
    statusCode = 413
    message = 'Request body too large'
    errorType = 'request_too_large'
  }

  logger.error(
    { statusCode, errorType },
    'An unexpected error occurred'
  )

  res.status(statusCode).json({
    message,
  })
}

export default errorHandler
