import { Request, Response, NextFunction } from 'express'
import { RowDataPacket } from 'mysql2'
import type { PoolConnection } from 'mysql2/promise'
import { randomUUID } from 'crypto'
import db from '../config/database'

type PasswordAttemptRow = RowDataPacket & {
  failed_attempts: number
  first_attempt_at: number
  blocked_until: number | null
}

type ReservationCountRow = RowDataPacket & {
  active_count: number
}

type DatabaseError = {
  code?: string
  errno?: number
}

export type PasswordChangeReservationLocals = {
  passwordChangeReservationId?: string
}

const MAX_ATTEMPTS = 5
const ATTEMPT_WINDOW = 15 * 60 * 1000
const BLOCK_DURATION = 15 * 60 * 1000
const RESERVATION_DURATION = 5 * 60 * 1000
const MAX_TRANSACTION_RETRIES = 3

const withTransaction = async <T>(
  operation: (connection: PoolConnection) => Promise<T>,
): Promise<T> => {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
    let connection: PoolConnection | undefined

    try {
      connection = await db.getConnection()
      await connection.beginTransaction()

      const result = await operation(connection)

      await connection.commit()
      return result
    } catch (error) {
      if (connection) {
        try {
          await connection.rollback()
        } catch {
        }
      }

      const databaseError = error as DatabaseError
      const isDeadlock =
        databaseError.code === 'ER_LOCK_DEADLOCK' ||
        databaseError.errno === 1213

      if (!isDeadlock || attempt === MAX_TRANSACTION_RETRIES) {
        throw error
      }
    } finally {
      connection?.release()
    }
  }

  throw new Error('Transaction failed after multiple attempts')
}

export const checkPasswordChangeAttempts = async (
  req: Request,
  res: Response<unknown, PasswordChangeReservationLocals>,
  next: NextFunction,
) => {
  const userId = req.userId!

  try {
    const reservationId = await withTransaction(async (connection) => {
      const now = Date.now()

      await connection.execute(
        `INSERT IGNORE INTO password_change_attempts
         (user_id, failed_attempts, first_attempt_at, blocked_until)
         VALUES (?, 0, ?, NULL)`,
        [userId, now],
      )

      const [rows] = await connection.execute<PasswordAttemptRow[]>(
        `SELECT failed_attempts, first_attempt_at, blocked_until
         FROM password_change_attempts
         WHERE user_id = ?
         FOR UPDATE`,
        [userId],
      )

      const attempt = rows[0]
      let failedAttempts = Number(attempt.failed_attempts)

      const firstAttemptAt = Number(attempt.first_attempt_at)
      const blockedUntil = attempt.blocked_until === null
        ? null
        : Number(attempt.blocked_until)

      if (
        (blockedUntil !== null && now >= blockedUntil) ||
        (blockedUntil === null &&
          now - firstAttemptAt >= ATTEMPT_WINDOW)
      ) {
        failedAttempts = 0

        await connection.execute(
          `UPDATE password_change_attempts
           SET failed_attempts = 0,
               first_attempt_at = ?,
               blocked_until = NULL
           WHERE user_id = ?`,
          [now, userId],
        )
      } else if (blockedUntil !== null && now < blockedUntil) {
        return null
      }

      await connection.execute(
        `DELETE FROM password_change_attempt_reservations
         WHERE user_id = ? AND expires_at <= ?`,
        [userId, now],
      )

      const [countRows] =
        await connection.execute<ReservationCountRow[]>(
          `SELECT COUNT(*) AS active_count
           FROM password_change_attempt_reservations
           WHERE user_id = ?`,
          [userId],
        )

      const activeCount = Number(countRows[0].active_count)

      if (failedAttempts + activeCount >= MAX_ATTEMPTS) {
        return null
      }

      const newReservationId = randomUUID()

      await connection.execute(
        `INSERT INTO password_change_attempt_reservations
         (reservation_id, user_id, expires_at)
         VALUES (?, ?, ?)`,
        [newReservationId, userId, now + RESERVATION_DURATION],
      )

      return newReservationId
    })

    if (!reservationId) {
      return res.status(429).json({
        message: 'Too many incorrect password attempts. Try again later.',
      })
    }

    res.locals.passwordChangeReservationId = reservationId

    return next()
  } catch (error) {
    return next(error)
  }
}

export const releasePasswordChangeReservation = async (
  reservationId: string,
) => {
  try {
    await db.execute(
      `DELETE FROM password_change_attempt_reservations
       WHERE reservation_id = ?`,
      [reservationId],
    )
  } catch (error) {
    throw error
  }
}

export const recordFailedPasswordChange = async (
  userId: number,
  reservationId: string,
) => {
  await withTransaction(async (connection) => {
    const now = Date.now()

    const [rows] = await connection.execute<PasswordAttemptRow[]>(
      `SELECT failed_attempts, first_attempt_at, blocked_until
       FROM password_change_attempts
       WHERE user_id = ?
       FOR UPDATE`,
      [userId],
    )

    const attempt = rows[0]

    if (!attempt) {
      throw new Error('Password attempt record not found')
    }

    let failedAttempts = Number(attempt.failed_attempts)
    let firstAttemptAt = Number(attempt.first_attempt_at)

    const blockedUntil = attempt.blocked_until === null
      ? null
      : Number(attempt.blocked_until)

    if (
      (blockedUntil !== null && now >= blockedUntil) ||
      (blockedUntil === null &&
        now - firstAttemptAt >= ATTEMPT_WINDOW)
    ) {
      failedAttempts = 0
      firstAttemptAt = now
    }

    failedAttempts += 1

    const newBlockedUntil = failedAttempts >= MAX_ATTEMPTS
      ? now + BLOCK_DURATION
      : null

    await connection.execute(
      `UPDATE password_change_attempts
       SET failed_attempts = ?,
           first_attempt_at = ?,
           blocked_until = ?
       WHERE user_id = ?`,
      [failedAttempts, firstAttemptAt, newBlockedUntil, userId],
    )
  })

  await db.execute(
    `DELETE FROM password_change_attempt_reservations
     WHERE reservation_id = ?`,
    [reservationId],
  )
}

export const resetPasswordChangeAttempts = async (
  userId: number,
  reservationId: string,
) => {
  try {
    await withTransaction(async (connection) => {
      await connection.execute(
        `UPDATE password_change_attempts
         SET failed_attempts = 0,
             first_attempt_at = ?,
             blocked_until = NULL
         WHERE user_id = ?`,
        [Date.now(), userId],
      )

      await connection.execute(
        `DELETE FROM password_change_attempt_reservations
         WHERE reservation_id = ?`,
        [reservationId],
      )
    })
  } catch (error) {
    throw error
  }
}
