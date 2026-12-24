
import { Request, Response } from 'express'
import {
  AuthError,
  LoginLookupError,
  signupUser,
  loginUser,
  getUserById,
} from '../services/authService'
import {
  recordFailedLogin,
  recordSuccessfulLogin,
  markLoginReservationVerified,
  releaseLoginReservation,
  settleLoginReservation,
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

const releaseReservationSafely = async (reservationId: string) => {
  const maxRetries = 3

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await releaseLoginReservation(reservationId)
      return true
    } catch (error) {
      const isQueueFull =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        error.message === 'Queue limit reached.'

      const isRetryable =
        isQueueFull ||
        (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          typeof error.code === 'string' &&
          [
            'ER_LOCK_DEADLOCK',
            'ER_LOCK_WAIT_TIMEOUT',
            'PROTOCOL_CONNECTION_LOST',
            'ECONNRESET',
            'ETIMEDOUT',
            'POOL_ENQUEUELIMIT',
          ].includes(error.code)
        )

      if (!isRetryable || attempt === maxRetries) {
        console.error('Failed to release login reservation:', error)
        return false
      }

      await new Promise((resolve) =>
        setTimeout(resolve, attempt * 200),
      )
    }
  }

  return false
}

const settleReservationSafely = async (reservationId: string) => {
  try {
    await settleLoginReservation(reservationId)
  } catch (error) {
    console.error('Failed to settle login reservation:', error)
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

  if (!reservationId) {
    return res.status(500).json({
      message: 'Unable to process login. Please try again.',
    })
  }

  try {
    if (!ip) {
      await releaseReservationSafely(reservationId)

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

    try {
      const result = await loginUser({
        email: email.trim(),
        password,
      })

      let verified = false

      try {
        verified = await markLoginReservationVerified(
          ip,
          reservationId,
        )
      } catch (error) {
        console.error(
          'Login reservation verification failed:',
          error,
        )
      }

      if (!verified) {
        console.error(
          'Login reservation could not be marked as verified:',
          reservationId,
        )

        await releaseReservationSafely(reservationId)
      } else {
        try {
          const recorded = await recordSuccessfulLogin(ip, reservationId)

          if (!recorded) {
            console.error(
              'Login reservation could not be finalized:',
              reservationId,
            )
          }
        } catch (finalizationError) {
          console.error(
            'Login reservation finalization failed:',
            finalizationError,
          )
        }
      }

      return res.status(200).json({
        message: 'Login successful',
        ...result,
      })
    } catch (error) {
      if (error instanceof LoginLookupError) {
        await releaseReservationSafely(reservationId)

        console.error('Login database lookup error:', error)

        return res.status(500).json({
          message: 'Unable to process login. Please try again.',
        })
      }

      if (error instanceof AuthError) {
        if (error.message === 'Invalid email or password') {
          try {
            const recorded = await recordFailedLogin(ip, reservationId)

            if (!recorded) {
              console.error(
                'Login failure could not be recorded:',
                reservationId,
              )

              await releaseReservationSafely(reservationId)

              return res.status(500).json({
                message: 'Unable to process login. Please try again.',
              })
            }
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
  } finally {
    await settleReservationSafely(reservationId)
  }
}

export const getCurrentUser = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = await getUserById(req.userId!)

    return res.status(200).json({ user })
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(404).json({
        message: error.message,
      })
    }

    console.error('Get current user error:', error)

    return res.status(500).json({
      message: 'Unable to fetch user details',
    })
  }
}
