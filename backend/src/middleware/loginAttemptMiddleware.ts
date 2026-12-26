
import { Request, Response, NextFunction } from 'express'
import { RowDataPacket } from 'mysql2'
import db from '../config/database'

type LoginAttemptRow = RowDataPacket & {
  blocked_until: number | null
}

export type LoginAttemptLocals = {
  loginAttemptIp?: string
}

const MAX_ATTEMPTS = 5
const BLOCK_DURATION = 10 * 60 * 1000

export const checkLoginAttempts = async (
  req: Request,
  res: Response<unknown, LoginAttemptLocals>,
  next: NextFunction,
) => {
  const ip = req.ip || 'unknown'

  try {
    await db.execute(
      `INSERT IGNORE INTO login_attempts
       (ip_address, failed_attempts, blocked_until)
       VALUES (?, 0, NULL)`,
      [ip],
    )

    const [rows] = await db.execute<LoginAttemptRow[]>(
      `SELECT blocked_until
       FROM login_attempts
       WHERE ip_address = ?`,
      [ip],
    )

    const blockedUntil = rows[0].blocked_until
    const now = Date.now()

    if (blockedUntil !== null && now < Number(blockedUntil)) {
      return res.status(429).json({
        message: 'Too many failed login attempts. Try again later.',
      })
    }

    if (blockedUntil !== null) {
      await db.execute(
        `UPDATE login_attempts
         SET failed_attempts = 0,
             blocked_until = NULL
         WHERE ip_address = ?`,
        [ip],
      )
    }

    res.locals.loginAttemptIp = ip

    return next()
  } catch (error) {
    return next(error)
  }
}

export const recordFailedLogin = async (ip: string) => {
  await db.execute(
    `UPDATE login_attempts
     SET blocked_until = CASE
       WHEN failed_attempts + 1 >= ? THEN ?
       ELSE blocked_until
     END,
     failed_attempts = failed_attempts + 1
     WHERE ip_address = ?`,
    [MAX_ATTEMPTS, Date.now() + BLOCK_DURATION, ip],
  )
}

export const resetLoginAttempts = async (ip: string) => {
  await db.execute(
    `UPDATE login_attempts
     SET failed_attempts = 0,
         blocked_until = NULL
     WHERE ip_address = ?`,
    [ip],
  )
}
