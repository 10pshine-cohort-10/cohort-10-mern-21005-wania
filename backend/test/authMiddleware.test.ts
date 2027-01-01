import { describe, it } from 'mocha'
import { expect } from 'chai'
import jwt from 'jsonwebtoken'
import JWT_SECRET from '../src/config/jwtConfig'
import { authenticateToken } from '../src/middleware/authMiddleware'

describe('Authentication Middleware', () => {
  it('should reject a request without a token', () => {
    const req: any = {
      headers: {},
    }

    const res: any = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code
        return this
      },
      json(data: any) {
        this.response = data
        return this
      },
    }

    let nextCalled = false

    authenticateToken(req, res, () => {
      nextCalled = true
    })

    expect(res.statusCode).to.equal(401)
    expect(nextCalled).to.equal(false)
  })

  it('should reject an invalid token', () => {
    const req: any = {
      headers: {
        authorization: 'Bearer invalid-token',
      },
    }

    const res: any = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code
        return this
      },
      json(data: any) {
        this.response = data
        return this
      },
    }

    let nextCalled = false

    authenticateToken(req, res, () => {
      nextCalled = true
    })

    expect(res.statusCode).to.equal(401)
    expect(nextCalled).to.equal(false)
  })

  it('should allow a request with a valid token', () => {
    const token = jwt.sign(
      { userId: 1 },
      JWT_SECRET,
      { expiresIn: '1h' },
    )

    const req: any = {
      headers: {
        authorization: `Bearer ${token}`,
      },
    }

    const res: any = {
      status() {
        return this
      },
      json() {
        return this
      },
    }

    let nextCalled = false

    authenticateToken(req, res, () => {
      nextCalled = true
    })

    expect(req.userId).to.equal(1)
    expect(nextCalled).to.equal(true)
  })
})
