import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { RowDataPacket, ResultSetHeader } from 'mysql2'
import type { PoolConnection } from 'mysql2/promise'
import db from '../config/database'
import JWT_SECRET from '../config/jwtConfig'

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthError'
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
  token_version: number
}

type CurrentUserRow = RowDataPacket & {
  id: number
  name: string
  email: string
}

const MAX_PASSWORD_BYTES = 72

const isPasswordTooLong = (password: string) =>
  Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES

const dummyPasswordHash = bcrypt.hashSync('dummy-password', 10)

export const signupUser = async ({ name, email, password }: SignupData) => {
  try {
    if (isPasswordTooLong(password)) {
      throw new AuthError('Password must not exceed 72 bytes')
    }

    const [existingUsers] = await db.execute<UserRow[]>(
      'SELECT id, name, email, password, token_version FROM users WHERE email = ?',
      [email],
    )

    if (existingUsers.length > 0) {
      throw new AuthError('Email is already registered')
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const [result] = await db.execute<ResultSetHeader>(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name, email, hashedPassword],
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

    const [users] = await db.execute<UserRow[]>(
      'SELECT id, name, email, password, token_version FROM users WHERE email = ?',
      [email],
    )

    const user = users[0]

    const passwordHash = user?.password ?? dummyPasswordHash
    const isPasswordValid = await bcrypt.compare(password, passwordHash)

    if (!user || !isPasswordValid) {
      throw new AuthError('Invalid email or password')
    }

    const token = jwt.sign(
      {
        userId: user.id,
        tokenVersion: user.token_version,
      },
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

export const changePassword = async (
  userId: number,
  currentPassword: string,
  newPassword: string,
  reservationId: string,
) => {
  let connection: PoolConnection | undefined

  try {
    if (isPasswordTooLong(currentPassword) || isPasswordTooLong(newPassword)) {
      throw new AuthError('Password must not exceed 72 bytes')
    }

    const [users] = await db.execute<UserRow[]>(
      'SELECT id, name, email, password, token_version FROM users WHERE id = ?',
      [userId],
    )

    const user = users[0]

    if (!user) {
      throw new AuthError('User not found')
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password,
    )

    if (!isCurrentPasswordValid) {
      throw new AuthError('Current password is incorrect')
    }

    if (currentPassword === newPassword) {
      throw new AuthError('New password must be different from current password')
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)

    connection = await db.getConnection()
    await connection.beginTransaction()

    await connection.execute(
      `SELECT user_id
       FROM password_change_attempts
       WHERE user_id = ?
       FOR UPDATE`,
      [userId],
    )

    const [currentUsers] = await connection.execute<UserRow[]>(
      `SELECT id, name, email, password, token_version
       FROM users
       WHERE id = ?
       FOR UPDATE`,
      [userId],
    )

    const currentUser = currentUsers[0]

    if (
      !currentUser ||
      currentUser.password !== user.password ||
      currentUser.token_version !== user.token_version
    ) {
      throw new AuthError(
        'Password was changed by another request. Please log in again.',
      )
    }

    const [reservation] = await connection.execute<ResultSetHeader>(
      `DELETE FROM password_change_attempt_reservations
       WHERE reservation_id = ?
         AND user_id = ?
         AND credential_version = ?
         AND status = 'pending'
         AND expires_at > ?`,
      [reservationId, userId, currentUser.token_version, Date.now()],
    )

    if (reservation.affectedRows === 0) {
      throw new Error('Password change reservation is no longer valid')
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE users
       SET password = ?, token_version = token_version + 1
       WHERE id = ? AND password = ? AND token_version = ?`,
      [hashedPassword, userId, user.password, user.token_version],
    )

    if (result.affectedRows === 0) {
      throw new AuthError(
        'Password was changed by another request. Please log in again.',
      )
    }

    await connection.execute(
      `UPDATE password_change_attempts
       SET failed_attempts = 0,
           first_attempt_at = ?,
           blocked_until = NULL
       WHERE user_id = ?`,
      [Date.now(), userId],
    )

    await connection.commit()
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback()
      } catch {
      }
    }

    if (error instanceof Error) {
      throw error
    }

    throw new Error('Password change failed')
  } finally {
    connection?.release()
  }
}

export const getUserById = async (userId: number) => {
  try {
    const [users] = await db.execute<CurrentUserRow[]>(
      'SELECT id, name, email FROM users WHERE id = ?',
      [userId],
    )

    return users[0] ?? null
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }

    throw new Error('Failed to retrieve user')
  }
}
