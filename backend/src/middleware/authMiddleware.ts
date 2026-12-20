import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { RowDataPacket } from 'mysql2'
import db from '../config/database'
import JWT_SECRET from '../config/jwtConfig'

type TokenPayload = {
  userId: number
  tokenVersion: number
}

type TokenVersionRow = RowDataPacket & {
  token_version: number
}

export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const token = req.cookies?.token

  if (!token) {
    return res.status(401).json({
      message: 'Access denied. Please log in.',
    })
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload

    if (
      typeof decoded.userId !== 'number' ||
      typeof decoded.tokenVersion !== 'number'
    ) {
      return res.status(401).json({
        message: 'Invalid or expired token',
      })
    }

    const [users] = await db.execute<TokenVersionRow[]>(
      'SELECT token_version FROM users WHERE id = ?',
      [decoded.userId],
    )

    const user = users[0]

    if (!user || user.token_version !== decoded.tokenVersion) {
      return res.status(401).json({
        message: 'Session expired. Please log in again.',
      })
    }

    req.userId = decoded.userId

    return next()
  } catch {
    return res.status(401).json({
      message: 'Invalid or expired token',
    })
  }
}
