import { Request, Response, NextFunction } from 'express'
import { RowDataPacket } from 'mysql2'
import type { PoolConnection } from 'mysql2/promise'
import { randomUUID } from 'crypto'
import db, { failureDb } from '../config/database'
import { markReservationForCleanup } from '../services/reservationCleanupService'

type LoginAttemptRow = RowDataPacket & {
  failed_attempts: number
  first_attempt_at: number
  blocked_until: number | null
}

type ReservationCountRow = RowDataPacket & {
  active_count: number
}

type DatabaseTimeRow = RowDataPacket & {
  db_now_ms: number | string
}

type LoginCheckResult = {
  blocked: boolean
  reservationId?: string
  reservationExpiresAt?: number
}

export type LoginReservationLocals = {
  loginReservationId?: string
  loginAttemptIp?: string
  loginReservationExpiresAt?: number
}

const MAX_ATTEMPTS = 5
const ATTEMPT_WINDOW = 15 * 60 * 1000
const BLOCK_DURATION = 15 * 60 * 1000
const RESERVATION_DURATION = 5 * 60 * 1000
const MAX_TRANSACTION_RETRIES = 3

const isRetryableError = (error: unknown): boolean => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'ER_LOCK_DEADLOCK' ||
      error.code === 'ER_LOCK_WAIT_TIMEOUT')
  )
}

const isPoolQueueFullError = (error: unknown): boolean => {
  return (
    error instanceof Error &&
    error.message === 'Queue limit reached.'
  )
}

const withTransaction = async <T>(
  pool: typeof db,
  operation: (connection: PoolConnection) => Promise<T>,
): Promise<T> => {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
    let connection: PoolConnection | undefined
    let shouldRetry = false

    try {
      connection = await pool.getConnection()
      await connection.beginTransaction()

      const result = await operation(connection)

      await connection.commit()

      return result
    } catch (error) {
      if (connection) {
        try {
          await connection.rollback()
        } catch {
          // Preserve the original error.
        }
      }

      if (!isRetryableError(error) || attempt === MAX_TRANSACTION_RETRIES) {
        throw error
      }

      shouldRetry = true
    } finally {
      connection?.release()
    }

    if (shouldRetry) {
      await new Promise((resolve) =>
        setTimeout(resolve, attempt * 100),
      )
    }
  }

  throw new Error('Unable to complete database transaction')
}

export const checkLoginAttempts = async (
  req: Request,
  res: Response<unknown, LoginReservationLocals>,
  next: NextFunction,
) => {
  const ip = req.ip || 'unknown'

  try {
    const result = await withTransaction<LoginCheckResult>(
      db,
      async (connection) => {
        const initializationTime = Date.now()

        await connection.execute(
          `INSERT IGNORE INTO login_attempts
           (ip_address, failed_attempts, first_attempt_at, blocked_until)
           VALUES (?, 0, ?, NULL)`,
          [ip, initializationTime],
        )

        const [rows] = await connection.execute<LoginAttemptRow[]>(
          `SELECT failed_attempts, first_attempt_at, blocked_until
           FROM login_attempts
           WHERE ip_address = ?
           FOR UPDATE`,
          [ip],
        )

        const now = Date.now()
        const attempt = rows[0]
        let failedAttempts = Number(attempt.failed_attempts)

        const firstAttemptAt = Number(attempt.first_attempt_at)
        const blockedUntil =
          attempt.blocked_until === null
            ? null
            : Number(attempt.blocked_until)

        if (
          (blockedUntil !== null && now >= blockedUntil) ||
          (blockedUntil === null &&
            now - firstAttemptAt >= ATTEMPT_WINDOW)
        ) {
          failedAttempts = 0

          await connection.execute(
            `UPDATE login_attempts
             SET failed_attempts = 0,
                 first_attempt_at = ?,
                 blocked_until = NULL
             WHERE ip_address = ?`,
            [now, ip],
          )
        } else if (blockedUntil !== null && now < blockedUntil) {
          return { blocked: true }
        }

        const [timeRows] =
          await connection.execute<DatabaseTimeRow[]>(
            `SELECT CAST(
               UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000
               AS UNSIGNED
             ) AS db_now_ms`,
          )

        const reservationNow = Number(timeRows[0].db_now_ms)
        const applicationNow = Date.now()

        // Expire reservations using the clock that created them.
        await connection.execute(
          `DELETE FROM login_attempt_reservations
           WHERE ip_address = ?
             AND (
               (time_source = 'application' AND expires_at <= ?)
               OR
               (time_source = 'database' AND expires_at <= ?)
             )`,
          [ip, applicationNow, reservationNow],
        )

        const [countRows] =
          await connection.execute<ReservationCountRow[]>(
            `SELECT COUNT(*) AS active_count
             FROM login_attempt_reservations
             WHERE ip_address = ?
               AND cleanup_requested = 0
               AND (
                 (time_source = 'application' AND expires_at > ?)
                 OR
                 (time_source = 'database' AND expires_at > ?)
               )`,
            [ip, applicationNow, reservationNow],
          )

        const activeCount = Number(countRows[0].active_count)

        if (failedAttempts + activeCount >= MAX_ATTEMPTS) {
          return { blocked: true }
        }

        const reservationId = randomUUID()
        const reservationExpiresAt =
          reservationNow + RESERVATION_DURATION

        await connection.execute(
          `INSERT INTO login_attempt_reservations
           (reservation_id, ip_address, expires_at, time_source)
           VALUES (?, ?, ?, 'database')`,
          [reservationId, ip, reservationExpiresAt],
        )

        return {
          blocked: false,
          reservationId,
          reservationExpiresAt,
        }
      },
    )

    if (result.blocked) {
      return res.status(429).json({
        message: 'Too many failed login attempts. Try again later.',
      })
    }

    res.locals.loginReservationId = result.reservationId
    res.locals.loginAttemptIp = ip
    res.locals.loginReservationExpiresAt = result.reservationExpiresAt

    return next()
  } catch (error) {
    return next(error)
  }
}

export const releaseLoginReservation = async (
  reservationId: string,
): Promise<boolean> => {
  return markReservationForCleanup(reservationId)
}

export const requestLoginReservationCleanup = async (
  reservationId: string,
): Promise<boolean> => {
  return markReservationForCleanup(reservationId)
}

export const recordFailedLogin = async (
  ip: string,
  reservationId: string,
) => {
  const recordAttempt = async (connection: PoolConnection) => {
    const initializationTime = Date.now()

    await connection.execute(
      `INSERT IGNORE INTO login_attempts
       (ip_address, failed_attempts, first_attempt_at, blocked_until)
       VALUES (?, 0, ?, NULL)`,
      [ip, initializationTime],
    )

    const [rows] = await connection.execute<LoginAttemptRow[]>(
      `SELECT failed_attempts, first_attempt_at, blocked_until
       FROM login_attempts
       WHERE ip_address = ?
       FOR UPDATE`,
      [ip],
    )

    const now = Date.now()
    const windowStart = now - ATTEMPT_WINDOW
    const blockedUntil = now + BLOCK_DURATION
    const attempt = rows[0]

    let failedAttempts = Number(attempt.failed_attempts)
    let firstAttemptAt = Number(attempt.first_attempt_at)

    let currentBlock =
      attempt.blocked_until === null
        ? null
        : Number(attempt.blocked_until)

    if (
      (currentBlock !== null && currentBlock <= now) ||
      (currentBlock === null && firstAttemptAt <= windowStart)
    ) {
      failedAttempts = 0
      firstAttemptAt = now
      currentBlock = null
    }

    failedAttempts += 1

    const newBlock =
      failedAttempts >= MAX_ATTEMPTS
        ? blockedUntil
        : currentBlock

    await connection.execute(
      `UPDATE login_attempts
       SET failed_attempts = ?,
           first_attempt_at = ?,
           blocked_until = ?
       WHERE ip_address = ?`,
      [failedAttempts, firstAttemptAt, newBlock, ip],
    )

    await connection.execute(
      `DELETE FROM login_attempt_reservations
       WHERE reservation_id = ?`,
      [reservationId],
    )
  }

  try {
    await withTransaction(failureDb, recordAttempt)
  } catch (error) {
    if (!isPoolQueueFullError(error)) {
      throw error
    }

    console.warn(
      'Failed-login pool queue is full. Using the main database pool.',
    )

    await withTransaction(db, recordAttempt)
  }
}
