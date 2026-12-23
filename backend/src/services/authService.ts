
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { RowDataPacket, ResultSetHeader } from 'mysql2'
import db from '../config/database'
import JWT_SECRET from '../config/jwtConfig'

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthError'
  }
}

export class LoginLookupError extends Error {
  cause: unknown

  constructor(cause: unknown) {
    super('Unable to look up user')
    this.name = 'LoginLookupError'
    this.cause = cause
  }
}

type SignupData = {
  name: string
  email: string
  password: string
}

type LoginData = {
  email: string
  password: string
}

type UserRow = RowDataPacket & {
  id: number
  name: string
  email: string
  password: string
}

type UserProfileRow = RowDataPacket & {
  id: number
  name: string
  email: string
}

const MAX_PASSWORD_BYTES = 72
const MAX_QUEUE_RETRIES = 3

const isPasswordTooLong = (password: string) =>
  Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES

const dummyPasswordHash = bcrypt.hashSync('dummy-password', 10)

const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms))

const withQueueRetry = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  for (let attempt = 1; attempt <= MAX_QUEUE_RETRIES; attempt++) {
    try {
      return await operation()
    } catch (error) {
      const isQueueFull =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        error.message === 'Queue limit reached.'

      if (!isQueueFull || attempt === MAX_QUEUE_RETRIES) {
        throw error
      }

      await delay(attempt * 200)
    }
  }

  throw new Error('Database query failed')
}

export const signupUser = async ({ name, email, password }: SignupData) => {
  try {
    if (isPasswordTooLong(password)) {
      throw new AuthError('Password must not exceed 72 bytes')
    }

    const [existingUsers] = await withQueueRetry(() =>
      db.execute<UserRow[]>(
        'SELECT id, name, email, password FROM users WHERE email = ?',
        [email],
      ),
    )

    if (existingUsers.length > 0) {
      throw new AuthError('Email is already registered')
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const [result] = await withQueueRetry(() =>
      db.execute<ResultSetHeader>(
        'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
        [name, email, hashedPassword],
      ),
    )

    return {
      id: result.insertId,
      name,
      email,
    }
  } catch (error) {
    if (error instanceof AuthError) {
      throw error
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ER_DUP_ENTRY'
    ) {
      throw new AuthError('Email is already registered')
    }

    if (error instanceof Error) {
      throw error
    }

    throw new Error('Signup failed')
  }
}

export const loginUser = async ({ email, password }: LoginData) => {
  try {
    if (isPasswordTooLong(password)) {
      throw new AuthError('Password must not exceed 72 bytes')
    }

    let users: UserRow[]

    try {
      const [rows] = await withQueueRetry(() =>
        db.execute<UserRow[]>(
          'SELECT id, name, email, password FROM users WHERE email = ?',
          [email],
        ),
      )

      users = rows
    } catch (error) {
      throw new LoginLookupError(error)
    }

    const user = users[0]

    const passwordHash = user?.password ?? dummyPasswordHash
    const isPasswordValid = await bcrypt.compare(password, passwordHash)

    if (!user || !isPasswordValid) {
      throw new AuthError('Invalid email or password')
    }

    const token = jwt.sign(
      { userId: user.id },
      JWT_SECRET,
      { expiresIn: '1d' },
    )

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    }
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }

    throw new Error('Login failed')
  }
}

export const getUserById = async (userId: number) => {
  try {
    const [users] = await withQueueRetry(() =>
      db.execute<UserProfileRow[]>(
        'SELECT id, name, email FROM users WHERE id = ?',
        [userId],
      ),
    )

    const user = users[0]

    if (!user) {
      throw new AuthError('User not found')
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
    }
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }

    throw new Error('Unable to fetch user')
  }
}
