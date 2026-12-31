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
  } else if (
    typeof error?.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  ) {
    statusCode = error.status
    message = 'Invalid request'
    errorType = 'client_error'
  }

  const errorDetails =
    errorType === 'unexpected_error' && error instanceof Error
      ? {
          errorName: error.name,
          stackFrames: error.stack?.split('\n').slice(1),
        }
      : {}

  logger.error(
    { statusCode, errorType, ...errorDetails },
    'An unexpected error occurred'
  )

  res.status(statusCode).json({
    message,
  })
}

export default errorHandler
