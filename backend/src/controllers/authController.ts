import { Request, Response } from 'express'
import {
  AuthError,
  signupUser,
  loginUser,
} from '../services/authService'
import {
  recordFailedLogin,
  releaseLoginReservation,
  requestLoginReservationCleanup,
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

const releaseReservationSafely = async (
  reservationId: string,
  expiresAt: number,
): Promise<void> => {
  try {
    const scheduled = releaseLoginReservation(
      reservationId,
      expiresAt,
    )

    if (!scheduled) {
      console.error(
        'Login reservation cleanup queue is full; expiry cleanup will remove it.',
      )
    }
  } catch (error) {
    console.error(
      'Failed to schedule login reservation release:',
      error,
    )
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

  try {
    const cleanupScheduled = requestLoginReservationCleanup(
      reservationId,
      expiresAt,
    )

    if (!cleanupScheduled) {
      console.error(
        'Login reservation cleanup queue is full; expiry cleanup will remove it.',
      )
    }
  } catch (error) {
    console.error(
      'Failed to schedule successful login reservation cleanup:',
      error,
    )
  }

  return res.status(200).json({
    message: 'Login successful',
    ...result,
  })
}
