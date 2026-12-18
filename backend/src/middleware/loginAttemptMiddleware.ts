import { Request, Response, NextFunction } from 'express'
import { RowDataPacket } from 'mysql2'
import type { PoolConnection } from 'mysql2/promise'
import { randomUUID } from 'crypto'
import db from '../config/database'

type LoginAttemptRow = RowDataPacket & {
  failed_attempts: number
  first_attempt_at: number
  blocked_until: number | null
}

type ReservationCountRow = RowDataPacket & {
  active_count: number
}

type LoginReservationRow = RowDataPacket & {
  ip_address: string
  window_start: number
  expires_at: number
}

type LoginCheckResult = {
  blocked: boolean
  reservationId?: string
}

export type LoginReservationLocals = {
  loginReservationId?: string
  loginAttemptIp?: string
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
    typeof error.code === 'string' &&
    (
      error.code === 'ER_LOCK_DEADLOCK' ||
      error.code === 'ER_LOCK_WAIT_TIMEOUT'
    )
  )
}

const withTransaction = async <T>(
  operation: (connection: PoolConnection) => Promise<T>,
): Promise<T> => {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
    let connection: PoolConnection | undefined
    let connectionDestroyed = false
    let shouldRetry = false

    try {
      connection = await db.getConnection()
      await connection.beginTransaction()

      const result = await operation(connection)

      await connection.commit()

      return result
    } catch (error) {
      let rollbackSucceeded = true

      if (connection) {
        try {
          await connection.rollback()
        } catch {
          rollbackSucceeded = false
          connectionDestroyed = true
          connection.destroy()
        }
      }

      if (
        rollbackSucceeded &&
        isRetryableError(error) &&
        attempt < MAX_TRANSACTION_RETRIES
      ) {
        shouldRetry = true
      } else {
        throw error
      }
    } finally {
      if (connection && !connectionDestroyed) {
        connection.release()
      }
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
      async (connection) => {
        await connection.execute(
          `INSERT IGNORE INTO login_attempts
           (ip_address, failed_attempts, first_attempt_at, blocked_until)
           VALUES (?, 0, ?, NULL)`,
          [ip, Date.now()],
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
        let firstAttemptAt = Number(attempt.first_attempt_at)

        const blockedUntil = attempt.blocked_until === null
          ? null
          : Number(attempt.blocked_until)

        if (
          (blockedUntil !== null && now >= blockedUntil) ||
          (blockedUntil === null &&
            now - firstAttemptAt >= ATTEMPT_WINDOW)
        ) {
          const previousFirstAttemptAt = firstAttemptAt

          failedAttempts = 0
          firstAttemptAt = now

          await connection.execute(
            `UPDATE login_attempts
             SET failed_attempts = 0,
                 first_attempt_at = ?,
                 blocked_until = NULL
             WHERE ip_address = ?`,
            [now, ip],
          )

          // Carry active reservations into the new window.
          await connection.execute(
            `UPDATE login_attempt_reservations
             SET window_start = ?
             WHERE ip_address = ?
               AND window_start = ?
               AND expires_at > ?`,
            [now, ip, previousFirstAttemptAt, now],
          )
        } else if (blockedUntil !== null && now < blockedUntil) {
          return { blocked: true }
        }

        await connection.execute(
          `DELETE FROM login_attempt_reservations
           WHERE ip_address = ? AND expires_at <= ?`,
          [ip, now],
        )

        const [countRows] =
          await connection.execute<ReservationCountRow[]>(
            `SELECT COUNT(*) AS active_count
             FROM login_attempt_reservations
             WHERE ip_address = ?`,
            [ip],
          )

        const activeCount = Number(countRows[0].active_count)

        if (failedAttempts + activeCount >= MAX_ATTEMPTS) {
          return { blocked: true }
        }

        const reservationId = randomUUID()

        await connection.execute(
          `INSERT INTO login_attempt_reservations
           (reservation_id, ip_address, window_start, expires_at)
           VALUES (?, ?, ?, ?)`,
          [
            reservationId,
            ip,
            firstAttemptAt,
            now + RESERVATION_DURATION,
          ],
        )

        return {
          blocked: false,
          reservationId,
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

    return next()
  } catch (error) {
    return next(error)
  }
}

export const releaseLoginReservation = async (
  reservationId: string,
) => {
  await db.execute(
    'DELETE FROM login_attempt_reservations WHERE reservation_id = ?',
    [reservationId],
  )
}

export const recordFailedLogin = async (
  ip: string,
  reservationId: string,
) => {
  await withTransaction(async (connection) => {
    await connection.execute(
      `INSERT IGNORE INTO login_attempts
       (ip_address, failed_attempts, first_attempt_at, blocked_until)
       VALUES (?, 0, ?, NULL)`,
      [ip, Date.now()],
    )

    const [rows] = await connection.execute<LoginAttemptRow[]>(
      `SELECT failed_attempts, first_attempt_at, blocked_until
       FROM login_attempts
       WHERE ip_address = ?
       FOR UPDATE`,
      [ip],
    )

    const [reservationRows] =
      await connection.execute<LoginReservationRow[]>(
        `SELECT ip_address, window_start, expires_at
         FROM login_attempt_reservations
         WHERE reservation_id = ?
         FOR UPDATE`,
        [reservationId],
      )

    const reservation = reservationRows[0]

    if (!reservation || reservation.ip_address !== ip) {
      return
    }

    const now = Date.now()

    if (Number(reservation.expires_at) <= now) {
      await connection.execute(
        `DELETE FROM login_attempt_reservations
         WHERE reservation_id = ? AND ip_address = ?`,
        [reservationId, ip],
      )

      return
    }

    const attempt = rows[0]
    let firstAttemptAt = Number(attempt.first_attempt_at)
    const reservationWindow = Number(reservation.window_start)

    if (reservationWindow !== firstAttemptAt) {
      await connection.execute(
        `DELETE FROM login_attempt_reservations
         WHERE reservation_id = ? AND ip_address = ?`,
        [reservationId, ip],
      )

      return
    }

    let failedAttempts = Number(attempt.failed_attempts)

    const currentBlock = attempt.blocked_until === null
      ? null
      : Number(attempt.blocked_until)

    const windowExpired =
      now - reservationWindow >= ATTEMPT_WINDOW

    const blockExpired =
      currentBlock !== null && now >= currentBlock

    let newBlock: number | null

    if (windowExpired && (currentBlock === null || blockExpired)) {
      firstAttemptAt = now
      failedAttempts = 1
      newBlock = null

      // Carry other active reservations into the new window.
      await connection.execute(
        `UPDATE login_attempt_reservations
         SET window_start = ?
         WHERE ip_address = ?
           AND window_start = ?
           AND expires_at > ?`,
        [now, ip, reservationWindow, now],
      )
    } else {
      failedAttempts += 1

      const activeBlock = blockExpired ? null : currentBlock

      newBlock = failedAttempts >= MAX_ATTEMPTS
        ? now + BLOCK_DURATION
        : activeBlock
    }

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
       WHERE reservation_id = ? AND ip_address = ?`,
      [reservationId, ip],
    )
  })
}
