import { Request, Response } from 'express'
import {
  AuthError,
  signupUser,
  loginUser,
  getUserById,
  changePassword as changePasswordService,
} from '../services/authService'
import {
  recordFailedLogin,
  releaseLoginReservation,
  LoginReservationLocals,
} from '../middleware/loginAttemptMiddleware'
import {
  recordFailedPasswordChange,
  resetPasswordChangeAttempts,
  releasePasswordChangeReservation,
  PasswordChangeReservationLocals,
} from '../middleware/passwordChangeAttemptMiddleware'

type SignupRequest = {
  name?: string
  email?: string
  password?: string
}

type LoginRequest = {
  email?: string
  password?: string
}

type ChangePasswordRequest = {
  currentPassword?: string
  newPassword?: string
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
}

const clearCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
}

const releaseReservationSafely = async (reservationId: string) => {
  const maxRetries = 3

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await releaseLoginReservation(reservationId)
      return
    } catch (error) {
      const isRetryable =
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
        ].includes(error.code)

      if (!isRetryable || attempt === maxRetries) {
        console.error('Failed to release login reservation:', error)
        return
      }

      await new Promise((resolve) =>
        setTimeout(resolve, attempt * 100),
      )
    }
  }
}

const releasePasswordReservationSafely = async (
  reservationId: string,
) => {
  try {
    await releasePasswordChangeReservation(reservationId)
  } catch (error) {
    console.error('Failed to release password change reservation:', error)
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
    if (reservationId) {
      await releaseReservationSafely(reservationId)
    }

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

    await releaseReservationSafely(reservationId)

    res.cookie('token', result.token, cookieOptions)

    return res.status(200).json({
      message: 'Login successful',
      user: result.user,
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

    await releaseReservationSafely(reservationId)

    console.error('Login error:', error)

    return res.status(500).json({
      message: 'Unable to process login. Please try again.',
    })
  }
}

export const getCurrentUser = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = await getUserById(req.userId!)

    if (!user) {
      res.clearCookie('token', clearCookieOptions)

      return res.status(401).json({
        message: 'User not found. Please log in again.',
      })
    }

    return res.status(200).json({ user })
  } catch (error) {
    console.error('Get current user error:', error)

    return res.status(500).json({
      message: 'Unable to fetch user details.',
    })
  }
}

export const changePassword = async (
  req: Request<{}, {}, ChangePasswordRequest>,
  res: Response<unknown, PasswordChangeReservationLocals>,
) => {
  const userId = req.userId!
  const reservationId = res.locals.passwordChangeReservationId

  if (!reservationId) {
    return res.status(500).json({
      message: 'Unable to process password change. Please try again.',
    })
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    await releasePasswordReservationSafely(reservationId)

    return res.status(400).json({
      message: 'Invalid request body',
    })
  }

  const { currentPassword, newPassword } = req.body

  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    !currentPassword ||
    !newPassword
  ) {
    await releasePasswordReservationSafely(reservationId)

    return res.status(400).json({
      message: 'Current password and new password are required',
    })
  }

  try {
    await changePasswordService(
      userId,
      currentPassword,
      newPassword,
    )
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.message === 'Current password is incorrect') {
        try {
          await recordFailedPasswordChange(userId, reservationId)
        } catch (recordError) {
          console.error('Failed to record password change attempt:', recordError)
          await releasePasswordReservationSafely(reservationId)

          return res.status(500).json({
            message: 'Unable to process password change. Please try again.',
          })
        }
      } else {
        await releasePasswordReservationSafely(reservationId)
      }

      return res.status(400).json({
        message: error.message,
      })
    }

    await releasePasswordReservationSafely(reservationId)

    console.error('Change password error:', error)

    return res.status(500).json({
      message: 'Unable to change password. Please try again.',
    })
  }

  try {
    await resetPasswordChangeAttempts(userId, reservationId)
  } catch (error) {
    console.error('Failed to reset password change attempts:', error)
    await releasePasswordReservationSafely(reservationId)
  }

  res.clearCookie('token', clearCookieOptions)

  return res.status(200).json({
    message: 'Password changed successfully. Please log in again.',
  })
}

export const logout = (
  req: Request,
  res: Response,
) => {
  res.clearCookie('token', clearCookieOptions)

  return res.status(200).json({
    message: 'Logout successful',
  })
}
