
import { Request, Response, NextFunction } from 'express'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import type { PoolConnection } from 'mysql2/promise'
import { randomUUID } from 'crypto'
import db from '../config/loginAttemptDatabase'

type LoginAttemptRow = RowDataPacket & {
  failed_attempts: number
  first_attempt_at: number
  blocked_until: number | null
}

type ReservationRow = RowDataPacket & {
  reservation_id: string
  ip_address: string
  window_started_at: number
  status: 'pending' | 'verified' | 'failed' | 'success' | 'expired'
  counted_as_failure: number | boolean
}

type ReservationCountRow = RowDataPacket & {
  active_count: number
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

const isRetryableError = (error: unknown) => {
  if (typeof error !== 'object' || error === null) {
    return false
  }

  if ('message' in error && error.message === 'Queue limit reached.') {
    return true
  }

  return (
    'code' in error &&
    typeof error.code === 'string' &&
    [
      'ER_LOCK_DEADLOCK',
      'ER_LOCK_WAIT_TIMEOUT',
      'POOL_ENQUEUELIMIT',
    ].includes(error.code)
  )
}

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

      if (!isRetryableError(error) || attempt === MAX_TRANSACTION_RETRIES) {
        throw error
      }
    } finally {
      connection?.release()
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 200))
  }

  throw new Error('Unable to complete database transaction')
}

const getLoginAttempt = async (
  connection: PoolConnection,
  ip: string,
) => {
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

  return rows[0]
}

const recoverExpiredReservations = async (
  connection: PoolConnection,
  ip: string,
  now: number,
  firstAttemptAt: number,
  failedAttempts: number,
  blockedUntil: number | null,
) => {
  const [reservations] = await connection.execute<ReservationRow[]>(
    `SELECT reservation_id, window_started_at, status,
            counted_as_failure
     FROM login_attempt_reservations
     WHERE ip_address = ?
       AND status = 'pending'
       AND expires_at <= ?
     FOR UPDATE`,
    [ip, now],
  )

  let updatedFailedAttempts = failedAttempts
  let updatedBlockedUntil = blockedUntil

  for (const reservation of reservations) {
    const belongsToCurrentWindow =
      Number(reservation.window_started_at) === firstAttemptAt &&
      now >= firstAttemptAt &&
      now - firstAttemptAt < ATTEMPT_WINDOW

    if (belongsToCurrentWindow && updatedBlockedUntil === null) {
      updatedFailedAttempts += 1

      if (updatedFailedAttempts >= MAX_ATTEMPTS) {
        updatedBlockedUntil = now + BLOCK_DURATION
      }

      await connection.execute(
        `UPDATE login_attempts
         SET failed_attempts = ?, blocked_until = ?
         WHERE ip_address = ?`,
        [updatedFailedAttempts, updatedBlockedUntil, ip],
      )

      await connection.execute(
        `UPDATE login_attempt_reservations
         SET status = 'failed',
             counted_as_failure = TRUE
         WHERE reservation_id = ? AND status = 'pending'`,
        [reservation.reservation_id],
      )
    } else {
      await connection.execute(
        `UPDATE login_attempt_reservations
         SET status = 'expired',
             counted_as_failure = FALSE
         WHERE reservation_id = ? AND status = 'pending'`,
        [reservation.reservation_id],
      )
    }
  }

  return {
    failedAttempts: updatedFailedAttempts,
    blockedUntil: updatedBlockedUntil,
  }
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
        const attempt = await getLoginAttempt(connection, ip)
        const now = Date.now()
        const cutoff = now - 7 * 24 * 60 * 60 * 1000

        await connection.execute(
          `DELETE FROM login_attempt_reservations
           WHERE ip_address = ?
             AND status <> 'pending'
             AND (
               (settled_at IS NOT NULL AND settled_at < ?)
               OR
               (settled_at IS NULL AND expires_at < ?)
             )
           LIMIT 100`,
          [ip, cutoff, cutoff],
        )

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

          await connection.execute(
            `UPDATE login_attempts
             SET failed_attempts = 0,
                 first_attempt_at = ?,
                 blocked_until = NULL
             WHERE ip_address = ?`,
            [now, ip],
          )
        }

        const recovered = await recoverExpiredReservations(
          connection,
          ip,
          now,
          firstAttemptAt,
          failedAttempts,
          blockedUntil,
        )

        failedAttempts = recovered.failedAttempts
        blockedUntil = recovered.blockedUntil

        if (blockedUntil !== null && now < blockedUntil) {
          return { blocked: true }
        }

        const [countRows] =
          await connection.execute<ReservationCountRow[]>(
            `SELECT COUNT(*) AS active_count
             FROM login_attempt_reservations
             WHERE ip_address = ?
               AND status = 'pending'
               AND expires_at > ?`,
            [ip, now],
          )

        const activeCount = Number(countRows[0].active_count)

        if (failedAttempts + activeCount >= MAX_ATTEMPTS) {
          return { blocked: true }
        }

        const reservationId = randomUUID()

        await connection.execute(
          `INSERT INTO login_attempt_reservations
           (reservation_id, ip_address, expires_at, status,
            window_started_at, counted_as_failure)
           VALUES (?, ?, ?, 'pending', ?, FALSE)`,
          [
            reservationId,
            ip,
            now + RESERVATION_DURATION,
            firstAttemptAt,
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
  try {
    const [rows] = await db.execute<ReservationRow[]>(
      `SELECT reservation_id, ip_address, window_started_at,
              status, counted_as_failure
       FROM login_attempt_reservations
       WHERE reservation_id = ?`,
      [reservationId],
    )

    const reservation = rows[0]

    if (!reservation) {
      return
    }

    await withTransaction(async (connection) => {
      const attempt = await getLoginAttempt(
        connection,
        reservation.ip_address,
      )

      const [reservations] = await connection.execute<ReservationRow[]>(
        `SELECT reservation_id, ip_address, window_started_at,
                status, counted_as_failure
         FROM login_attempt_reservations
         WHERE reservation_id = ?
         FOR UPDATE`,
        [reservationId],
      )

      const currentReservation = reservations[0]

      if (!currentReservation) {
        return
      }

      if (currentReservation.status === 'pending') {
        await connection.execute(
          `UPDATE login_attempt_reservations
           SET status = 'expired'
           WHERE reservation_id = ? AND status = 'pending'`,
          [reservationId],
        )
        return
      }

      const belongsToCurrentWindow =
        Number(currentReservation.window_started_at) ===
        Number(attempt.first_attempt_at)

      const wasCounted =
        Number(currentReservation.counted_as_failure) === 1

      if (
        currentReservation.status === 'failed' &&
        wasCounted &&
        belongsToCurrentWindow
      ) {
        const failedAttempts = Math.max(
          0,
          Number(attempt.failed_attempts) - 1,
        )

        const blockedUntil =
          failedAttempts < MAX_ATTEMPTS
            ? null
            : attempt.blocked_until

        await connection.execute(
          `UPDATE login_attempts
           SET failed_attempts = ?, blocked_until = ?
           WHERE ip_address = ?`,
          [failedAttempts, blockedUntil, reservation.ip_address],
        )

        await connection.execute(
          `UPDATE login_attempt_reservations
           SET status = 'expired',
               counted_as_failure = FALSE
           WHERE reservation_id = ?`,
          [reservationId],
        )
      }
    })
  } catch (error) {
    throw error
  }
}

export const recordFailedLogin = async (
  ip: string,
  reservationId: string,
) => {
  return await withTransaction(async (connection) => {
    const attempt = await getLoginAttempt(connection, ip)

    const [reservations] = await connection.execute<ReservationRow[]>(
      `SELECT reservation_id, window_started_at, status,
              counted_as_failure
       FROM login_attempt_reservations
       WHERE reservation_id = ? AND ip_address = ?
       FOR UPDATE`,
      [reservationId, ip],
    )

    const reservation = reservations[0]

    if (!reservation) {
      return false
    }

    if (
      reservation.status !== 'pending' &&
      reservation.status !== 'expired' &&
      reservation.status !== 'failed'
    ) {
      return false
    }

    const now = Date.now()
    let failedAttempts = Number(attempt.failed_attempts)
    let firstAttemptAt = Number(attempt.first_attempt_at)

    let blockedUntil = attempt.blocked_until === null
      ? null
      : Number(attempt.blocked_until)

    const windowExpired =
      (blockedUntil !== null && now >= blockedUntil) ||
      (blockedUntil === null &&
        now - firstAttemptAt >= ATTEMPT_WINDOW)

    if (windowExpired) {
      failedAttempts = 0
      firstAttemptAt = now
      blockedUntil = null
    }

    const alreadyCounted =
      reservation.status === 'failed' &&
      Number(reservation.counted_as_failure) === 1 &&
      Number(reservation.window_started_at) === firstAttemptAt &&
      !windowExpired

    if (alreadyCounted) {
      return true
    }

    failedAttempts += 1

    if (failedAttempts >= MAX_ATTEMPTS && blockedUntil === null) {
      blockedUntil = now + BLOCK_DURATION
    }

    await connection.execute(
      `UPDATE login_attempts
       SET failed_attempts = ?,
           first_attempt_at = ?,
           blocked_until = ?
       WHERE ip_address = ?`,
      [failedAttempts, firstAttemptAt, blockedUntil, ip],
    )

    await connection.execute(
      `UPDATE login_attempt_reservations
       SET status = 'failed',
           window_started_at = ?,
           counted_as_failure = TRUE
       WHERE reservation_id = ?`,
      [firstAttemptAt, reservationId],
    )

    return true
  })
}

export const markLoginReservationVerified = async (
  ip: string,
  reservationId: string,
) => {
  return await withTransaction(async (connection) => {
    const attempt = await getLoginAttempt(connection, ip)

    const [reservations] = await connection.execute<ReservationRow[]>(
      `SELECT reservation_id, window_started_at, status,
              counted_as_failure
       FROM login_attempt_reservations
       WHERE reservation_id = ? AND ip_address = ?
       FOR UPDATE`,
      [reservationId, ip],
    )

    const reservation = reservations[0]

    if (!reservation) {
      return false
    }

    if (
      reservation.status === 'verified' ||
      reservation.status === 'success'
    ) {
      return true
    }

    const wasCounted =
      Number(reservation.counted_as_failure) === 1

    const belongsToCurrentWindow =
      Number(reservation.window_started_at) ===
      Number(attempt.first_attempt_at)

    if (
      reservation.status === 'failed' &&
      wasCounted &&
      belongsToCurrentWindow
    ) {
      const failedAttempts = Math.max(
        0,
        Number(attempt.failed_attempts) - 1,
      )

      const blockedUntil =
        failedAttempts < MAX_ATTEMPTS
          ? null
          : attempt.blocked_until

      await connection.execute(
        `UPDATE login_attempts
         SET failed_attempts = ?, blocked_until = ?
         WHERE ip_address = ?`,
        [failedAttempts, blockedUntil, ip],
      )
    }

    await connection.execute(
      `UPDATE login_attempt_reservations
       SET status = 'verified',
           counted_as_failure = FALSE
       WHERE reservation_id = ? AND ip_address = ?`,
      [reservationId, ip],
    )

    return true
  })
}

export const recordSuccessfulLogin = async (
  ip: string,
  reservationId: string,
) => {
  return await withTransaction(async (connection) => {
    await getLoginAttempt(connection, ip)

    const [reservations] = await connection.execute<ReservationRow[]>(
      `SELECT reservation_id, window_started_at, status,
              counted_as_failure
       FROM login_attempt_reservations
       WHERE reservation_id = ? AND ip_address = ?
       FOR UPDATE`,
      [reservationId, ip],
    )

    const reservation = reservations[0]

    if (!reservation) {
      return false
    }

    if (reservation.status === 'success') {
      return true
    }

    if (reservation.status !== 'verified') {
      return false
    }

    await connection.execute(
      `UPDATE login_attempt_reservations
       SET status = 'success'
       WHERE reservation_id = ? AND status = 'verified'`,
      [reservationId],
    )

    return true
  })
}

export const settleLoginReservation = async (
  reservationId: string,
) => {
  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE login_attempt_reservations
     SET settled_at = COALESCE(settled_at, ?)
     WHERE reservation_id = ?`,
    [Date.now(), reservationId],
  )

  console.log('Reservation settlement:', {
    reservationId,
    affectedRows: result.affectedRows,
  })
}
