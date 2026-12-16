import { Request, Response } from 'express'
import {
  AuthError,
  signupUser,
  loginUser,
} from '../services/authService'
import {
  recordFailedLogin,
  releaseLoginReservation,
  LoginReservationLocals,
} from '../middleware/loginAttemptMiddleware'

type SignupRequest = {
  name?: string
  email?: string
  password?: string
}

type LoginRequest = {
  email?: string
  password?: string
}

const CLEANUP_WAIT_LIMIT = 5000
const MAX_CLEANUP_TASKS = 50

const cleanupTasks = new Map<string, Promise<boolean>>()

const isRetryableCleanupError = (error: unknown): boolean => {
  if (error instanceof Error && error.message === 'Queue limit reached.') {
    return true
  }

  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    [
      'POOL_ENQUEUELIMIT',
      'ER_LOCK_DEADLOCK',
      'ER_LOCK_WAIT_TIMEOUT',
      'PROTOCOL_CONNECTION_LOST',
      'ECONNRESET',
      'ETIMEDOUT',
      'ECONNREFUSED',
      'EPIPE',
      'EHOSTUNREACH',
    ].includes(error.code)
  )
}

const startBackgroundCleanup = (
  reservationId: string,
  expiresAt: number,
): Promise<boolean> => {
  const existingTask = cleanupTasks.get(reservationId)

  if (existingTask) {
    return existingTask
  }

  if (cleanupTasks.size >= MAX_CLEANUP_TASKS) {
    console.warn('Maximum background cleanup tasks reached.')
    return Promise.resolve(false)
  }

  const task = (async () => {
    let attempt = 0
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    try {
      while (Date.now() < expiresAt) {
        let timeout: ReturnType<typeof setTimeout> | undefined

        try {
          const remainingTime = expiresAt - Date.now()

          const cleanupResult = await Promise.race([
            releaseLoginReservation(reservationId).then(() => true),
            new Promise<false>((resolve) => {
              timeout = setTimeout(resolve, remainingTime, false)
            }),
          ])

          if (timeout) {
            clearTimeout(timeout)
          }

          if (!cleanupResult) {
            return false
          }

          return true
        } catch (error) {
          if (timeout) {
            clearTimeout(timeout)
          }

          if (!isRetryableCleanupError(error)) {
            console.error('Failed to release login reservation:', error)
            return false
          }

          attempt += 1

          const remainingTime = expiresAt - Date.now()

          if (remainingTime <= 0) {
            return false
          }

          await new Promise<void>((resolve) => {
            retryTimer = setTimeout(() => {
              retryTimer = undefined
              resolve()
            }, Math.min(attempt * 250, 5000, remainingTime))
          })
        }
      }

      return false
    } finally {
      if (retryTimer) {
        clearTimeout(retryTimer)
      }
    }
  })()

  cleanupTasks.set(reservationId, task)

  void task.finally(() => {
    cleanupTasks.delete(reservationId)
  })

  return task
}

const releaseReservationSafely = async (
  reservationId: string,
  expiresAt: number,
): Promise<boolean> => {
  const cleanupTask = startBackgroundCleanup(reservationId, expiresAt)

  let timeout: ReturnType<typeof setTimeout> | undefined

  const timedOut = new Promise<false>((resolve) => {
    timeout = setTimeout(
      () => resolve(false),
      CLEANUP_WAIT_LIMIT,
    )
  })

  try {
    return await Promise.race([cleanupTask, timedOut])
  } catch (error) {
    console.error('Reservation cleanup error:', error)
    return false
  } finally {
    if (timeout) {
      clearTimeout(timeout)
    }
  }
}

export const signup = async (
  req: Request<{}, {}, SignupRequest>,
  res: Response,
) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({
      message: 'Invalid request body',
    })
  }

  const { name, email, password } = req.body

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !name.trim() ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      message: 'Name, email, and password are required',
    })
  }

  try {
    const user = await signupUser({
      name: name.trim(),
      email: email.trim(),
      password,
    })

    return res.status(201).json({
      message: 'User registered successfully',
      user,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(400).json({
        message: error.message,
      })
    }

    console.error('Signup error:', error)

    return res.status(500).json({
      message: 'Unable to register user. Please try again.',
    })
  }
}

export const login = async (
  req: Request<{}, {}, LoginRequest>,
  res: Response<unknown, LoginReservationLocals>,
) => {
  const reservationId = res.locals.loginReservationId
  const ip = res.locals.loginAttemptIp
  const expiresAt = res.locals.loginReservationExpiresAt

  if (!reservationId || !ip || !expiresAt) {
    return res.status(500).json({
      message: 'Unable to process login. Please try again.',
    })
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    await releaseReservationSafely(reservationId, expiresAt)

    return res.status(400).json({
      message: 'Invalid request body',
    })
  }

  const { email, password } = req.body

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password
  ) {
    await releaseReservationSafely(reservationId, expiresAt)

    return res.status(400).json({
      message: 'Email and password are required',
    })
  }

  let result

  try {
    result = await loginUser({
      email: email.trim(),
      password,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.message === 'Invalid email or password') {
        try {
          await recordFailedLogin(ip, reservationId)
        } catch (recordError) {
          console.error('Failed to record login attempt:', recordError)
          await releaseReservationSafely(reservationId, expiresAt)

          return res.status(500).json({
            message: 'Unable to process login. Please try again.',
          })
        }

        return res.status(401).json({
          message: error.message,
        })
      }

      await releaseReservationSafely(reservationId, expiresAt)

      return res.status(400).json({
        message: error.message,
      })
    }

    console.error('Login error:', error)
    await releaseReservationSafely(reservationId, expiresAt)

    return res.status(500).json({
      message: 'Unable to process login. Please try again.',
    })
  }

  void startBackgroundCleanup(reservationId, expiresAt)
    .then((released) => {
      if (!released) {
        console.warn(
          'Login successful, but reservation cleanup failed:',
          reservationId,
        )
      }
    })
    .catch((error) => {
      console.error('Background reservation cleanup error:', error)
    })

  return res.status(200).json({
    message: 'Login successful',
    ...result,
  })
}
