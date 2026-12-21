import { Request, Response } from 'express'
import {
  AuthError,
  signupUser,
  loginUser,
  getUserById,
  changePassword as changePasswordService,
} from '../services/authService'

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
      message: 'Email and password are required',
    })
  }

  try {
    const result = await loginUser({
      email: email.trim(),
      password,
    })

    return res.status(200).json({
      message: 'Login successful',
      token: result.token,
      user: result.user,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(401).json({
        message: error.message,
      })
    }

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
  res: Response,
) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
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
    return res.status(400).json({
      message: 'Current password and new password are required',
    })
  }

  try {
    const result = await changePasswordService(
      req.userId!,
      currentPassword,
      newPassword,
      req.tokenVersion!,
    )

    return res.status(200).json({
      message: 'Password changed successfully.',
      token: result.token,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(400).json({
        message: error.message,
      })
    }

    console.error('Change password error:', error)

    return res.status(500).json({
      message: 'Unable to change password. Please try again.',
    })
  }
}

export const logout = (
  req: Request,
  res: Response,
) => {
  return res.status(200).json({
    message: 'Logout successful',
  })
}
