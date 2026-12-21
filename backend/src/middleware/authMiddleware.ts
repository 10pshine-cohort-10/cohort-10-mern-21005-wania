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
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Access denied. Please log in.',
    })
  }

  const token = authHeader.split(' ')[1]

  if (!token) {
    return res.status(401).json({
      message: 'Access denied. Please log in.',
    })
  }

  let decoded: TokenPayload

  try {
    decoded = jwt.verify(token, JWT_SECRET) as TokenPayload
  } catch {
    return res.status(401).json({
      message: 'Invalid or expired token',
    })
  }

  if (
    !Number.isInteger(decoded.userId) ||
    decoded.userId <= 0 ||
    typeof decoded.tokenVersion !== 'number'
  ) {
    return res.status(401).json({
      message: 'Invalid or expired token',
    })
  }

  try {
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
    req.tokenVersion = decoded.tokenVersion

    return next()
  } catch (error) {
    return next(error)
  }
}