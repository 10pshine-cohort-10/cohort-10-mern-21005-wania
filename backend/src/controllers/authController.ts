import { Request, Response } from 'express'
import {
  AuthError,
  signupUser,
  loginUser,
  getUserById,
} from '../services/authService'
import logger from '../config/logger'

type SignupRequest = {
  name?: string
  email?: string
  password?: string
}

type LoginRequest = {
  email?: string
  password?: string
}

export const signup = async (
  req: Request<{}, unknown, SignupRequest>,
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
      message: 'Please enter your name, email, and password.',
    })
  }

  if (
    Array.from(name.trim()).length > 100 ||
    Array.from(email.trim().toLowerCase()).length > 255
  ) {
    return res.status(400).json({
      message: 'Name or email is too long.',
    })
  }

  try {
    const user = await signupUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    })

    logger.info('User signed up successfully')

    return res.status(201).json({
      message: 'Account created successfully.',
      user,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      const message =
        error.message === 'Email is already registered'
          ? 'This email is already registered.'
          : error.message

      return res.status(400).json({ message })
    }

    if ((error as { code?: string })?.code === 'POOL_ENQUEUELIMIT') {
      return res.status(503).json({
        message: 'Service is busy. Please try again shortly.',
      })
    }

    logger.error(error, 'Signup error')

    return res.status(500).json({
      message: 'Something went wrong. Please try again.',
    })
  }
}

export const login = async (
  req: Request<{}, unknown, LoginRequest>,
  res: Response,
) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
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
    return res.status(400).json({
      message: 'Please enter your email and password.',
    })
  }

  try {
    const result = await loginUser({
      email: email.trim().toLowerCase(),
      password,
    })

    logger.info('User logged in successfully')

    return res.status(200).json({
      message: 'Login successful.',
      ...result,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      const statusCode =
        error.message.startsWith('Password is too long')
          ? 400
          : 401

      return res.status(statusCode).json({
        message:
          error.message === 'Invalid email or password'
            ? 'Invalid email or password.'
            : error.message,
      })
    }

    if ((error as { code?: string })?.code === 'POOL_ENQUEUELIMIT') {
      return res.status(503).json({
        message: 'Service is busy. Please try again shortly.',
      })
    }

    logger.error(error, 'Login error')

    return res.status(500).json({
      message: 'Something went wrong. Please try again.',
    })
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
        message: 'User not found.',
      })
    }

    if ((error as { code?: string })?.code === 'POOL_ENQUEUELIMIT') {
      return res.status(503).json({
        message: 'Service is busy. Please try again shortly.',
      })
    }

    logger.error(error, 'Get current user error')

    return res.status(500).json({
      message: 'Something went wrong. Please try again.',
    })
  }
}
