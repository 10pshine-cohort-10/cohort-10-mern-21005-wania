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

type UserTokenVersionRow = RowDataPacket & {
  token_version: number
}

type ReservationRow = RowDataPacket & {
  reservation_id: string
  credential_version: number
  failed_at: number | null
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

const settleFailedReservations = async (
  connection: PoolConnection,
  userId: number,
  now: number,
  attempt: PasswordAttemptRow,
  tokenVersion: number,
) => {
  let failedAttempts = Number(attempt.failed_attempts)
  let firstAttemptAt = Number(attempt.first_attempt_at)

  let blockedUntil = attempt.blocked_until === null
    ? null
    : Number(attempt.blocked_until)

  if (
    (blockedUntil !== null && now >= blockedUntil) ||
    (blockedUntil === null &&
      now - firstAttemptAt >= ATTEMPT_WINDOW)
  ) {
    failedAttempts = 0
    firstAttemptAt = now
    blockedUntil = null
  }

  await connection.execute(
    `UPDATE password_change_attempt_reservations
     SET status = 'failed',
         failed_at = ?
     WHERE user_id = ?
       AND status = 'pending'
       AND expires_at <= ?`,
    [now, userId, now],
  )

  const [reservations] =
    await connection.execute<ReservationRow[]>(
      `SELECT reservation_id, credential_version, failed_at
       FROM password_change_attempt_reservations
       WHERE user_id = ?
         AND status = 'failed'
       FOR UPDATE`,
      [userId],
    )

  for (const reservation of reservations) {
    const failureTime = reservation.failed_at === null
      ? null
      : Number(reservation.failed_at)

    const isWithinWindow =
      failureTime !== null &&
      now - failureTime < ATTEMPT_WINDOW

    if (
      Number(reservation.credential_version) === tokenVersion &&
      isWithinWindow
    ) {
      failedAttempts += 1

      blockedUntil = failedAttempts >= MAX_ATTEMPTS
        ? now + BLOCK_DURATION
        : null
    }

    await connection.execute(
      `DELETE FROM password_change_attempt_reservations
       WHERE reservation_id = ?`,
      [reservation.reservation_id],
    )
  }

  await connection.execute(
    `UPDATE password_change_attempts
     SET failed_attempts = ?,
         first_attempt_at = ?,
         blocked_until = ?
     WHERE user_id = ?`,
    [failedAttempts, firstAttemptAt, blockedUntil, userId],
  )

  return {
    failedAttempts,
    firstAttemptAt,
    blockedUntil,
  }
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

      const [attemptRows] =
        await connection.execute<PasswordAttemptRow[]>(
          `SELECT failed_attempts, first_attempt_at, blocked_until
           FROM password_change_attempts
           WHERE user_id = ?
           FOR UPDATE`,
          [userId],
        )

      const attempt = attemptRows[0]

      if (!attempt) {
        throw new Error('Password attempt record not found')
      }

      const [userRows] =
        await connection.execute<UserTokenVersionRow[]>(
          `SELECT token_version
           FROM users
           WHERE id = ?
           FOR UPDATE`,
          [userId],
        )

      const user = userRows[0]

      if (!user) {
        throw new Error('User not found')
      }

      const result = await settleFailedReservations(
        connection,
        userId,
        now,
        attempt,
        Number(user.token_version),
      )

      if (
        result.blockedUntil !== null &&
        now < result.blockedUntil
      ) {
        return null
      }

      const [countRows] =
        await connection.execute<ReservationCountRow[]>(
          `SELECT COUNT(*) AS active_count
           FROM password_change_attempt_reservations
           WHERE user_id = ?
             AND status = 'pending'
             AND expires_at > ?`,
          [userId, now],
        )

      const activeCount = Number(countRows[0].active_count)

      if (result.failedAttempts + activeCount >= MAX_ATTEMPTS) {
        return null
      }

      const newReservationId = randomUUID()

      await connection.execute(
        `INSERT INTO password_change_attempt_reservations
         (reservation_id, user_id, expires_at, credential_version, status)
         VALUES (?, ?, ?, ?, 'pending')`,
        [
          newReservationId,
          userId,
          now + RESERVATION_DURATION,
          Number(user.token_version),
        ],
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
  await db.execute(
    `DELETE FROM password_change_attempt_reservations
     WHERE reservation_id = ?
       AND status = 'pending'`,
    [reservationId],
  )
}

export const recordFailedPasswordChange = async (
  userId: number,
  reservationId: string,
) => {
  await withTransaction(async (connection) => {
    const now = Date.now()

    await connection.execute(
      `UPDATE password_change_attempt_reservations
       SET status = 'failed',
           failed_at = ?
       WHERE reservation_id = ?
         AND user_id = ?
         AND status = 'pending'`,
      [now, reservationId, userId],
    )
  })

  await withTransaction(async (connection) => {
    const now = Date.now()

    const [attemptRows] =
      await connection.execute<PasswordAttemptRow[]>(
        `SELECT failed_attempts, first_attempt_at, blocked_until
         FROM password_change_attempts
         WHERE user_id = ?
         FOR UPDATE`,
        [userId],
      )

    const attempt = attemptRows[0]

    if (!attempt) {
      throw new Error('Password attempt record not found')
    }

    const [userRows] =
      await connection.execute<UserTokenVersionRow[]>(
        `SELECT token_version
         FROM users
         WHERE id = ?
         FOR UPDATE`,
        [userId],
      )

    const user = userRows[0]

    if (!user) {
      throw new Error('User not found')
    }

    await settleFailedReservations(
      connection,
      userId,
      now,
      attempt,
      Number(user.token_version),
    )
  })
}
