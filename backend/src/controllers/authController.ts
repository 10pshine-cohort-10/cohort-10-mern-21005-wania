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

const cleanupTasks = new Map<string, Promise<boolean>>()

const isRetryableCleanupError = (error: unknown): boolean => {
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
): Promise<boolean> => {
  const existingTask = cleanupTasks.get(reservationId)

  if (existingTask) {
    return existingTask
  }

  const task = (async () => {
    let attempt = 0

    while (true) {
      try {
        await releaseLoginReservation(reservationId)
        return true
      } catch (error) {
        if (!isRetryableCleanupError(error)) {
          console.error('Failed to release login reservation:', error)
          return false
        }

        attempt += 1

        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(attempt * 250, 5000)),
        )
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
): Promise<boolean> => {
  const cleanupTask = startBackgroundCleanup(reservationId)

  let timeout: ReturnType<typeof setTimeout> | undefined

  const timedOut = new Promise<false>((resolve) => {
    timeout = setTimeout(
      () => resolve(false),
      CLEANUP_WAIT_LIMIT,
    )
  })

  try {
    return await Promise.race([cleanupTask, timedOut])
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

  if (!reservationId || !ip) {
    return res.status(500).json({
      message: 'Unable to process login. Please try again.',
    })
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    await releaseReservationSafely(reservationId)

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
    await releaseReservationSafely(reservationId)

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
          await releaseReservationSafely(reservationId)

          return res.status(500).json({
            message: 'Unable to process login. Please try again.',
          })
        }

        return res.status(401).json({
          message: error.message,
        })
      }

      await releaseReservationSafely(reservationId)

      return res.status(400).json({
        message: error.message,
      })
    }

    console.error('Login error:', error)
    await releaseReservationSafely(reservationId)

    return res.status(500).json({
      message: 'Unable to process login. Please try again.',
    })
  }

  const reservationReleased =
    await releaseReservationSafely(reservationId)

  if (!reservationReleased) {
    return res.status(503).json({
      message: 'Unable to complete login. Please try again.',
    })
  }

  return res.status(200).json({
    message: 'Login successful',
    ...result,
  })
}
