import { describe, it, beforeEach, afterEach } from 'mocha'
import { expect } from 'chai'
import sinon from 'sinon'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import db from '../src/config/database'
import JWT_SECRET from '../src/config/jwtConfig'
import {
  AuthError,
  signupUser,
  loginUser,
  getUserById,
} from '../src/services/authService'

describe('Authentication Service', () => {
  let executeStub: sinon.SinonStub

  beforeEach(() => {
    executeStub = sinon.stub(db, 'execute')
  })

  afterEach(() => {
    sinon.restore()
  })

  describe('signupUser', () => {
    it('should create a user successfully', async () => {
      try {
        executeStub.onFirstCall().resolves([[], []] as any)
        executeStub.onSecondCall().resolves([
          { insertId: 1 },
          [],
        ] as any)

        const result = await signupUser({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
        })

        expect(result).to.deep.equal({
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        })

        const insertValues = executeStub.secondCall.args[1] as string[]

        expect(insertValues[2]).not.to.equal('password123')
        expect(await bcrypt.compare('password123', insertValues[2])).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject a password shorter than 8 characters', async () => {
      try {
        await signupUser({
          name: 'Test User',
          email: 'test@example.com',
          password: 'short',
        })

        expect.fail('Expected signup to reject the password')
      } catch (error) {
        expect(error).to.be.instanceOf(AuthError)
      }
    })

    it('should reject an email that is already registered', async () => {
      executeStub.resolves([[{ id: 1 }], []] as any)

      try {
        await signupUser({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
        })

        expect.fail('Expected signup to reject the duplicate email')
      } catch (error) {
        expect(error).to.be.instanceOf(AuthError)
        expect((error as Error).message).to.equal(
          'Email is already registered',
        )
      }
    })
  })

  describe('loginUser', () => {
    it('should login a user with correct credentials', async () => {
      try {
        const passwordHash = await bcrypt.hash('password123', 10)

        executeStub.resolves([
          [{
            id: 1,
            name: 'Test User',
            email: 'test@example.com',
            password: passwordHash,
          }],
          [],
        ] as any)

        const result = await loginUser({
          email: 'test@example.com',
          password: 'password123',
        })

        expect(result.user).to.deep.equal({
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        })

        const decoded = jwt.verify(result.token, JWT_SECRET) as {
          userId: number
        }

        expect(decoded.userId).to.equal(1)
      } catch (error) {
        throw error
      }
    })

    it('should reject incorrect login credentials', async () => {
      executeStub.resolves([[], []] as any)

      try {
        await loginUser({
          email: 'unknown@example.com',
          password: 'password123',
        })

        expect.fail('Expected login to reject invalid credentials')
      } catch (error) {
        expect(error).to.be.instanceOf(AuthError)
        expect((error as Error).message).to.equal(
          'Invalid email or password',
        )
      }
    })
  })

  describe('getUserById', () => {
    it('should return a user profile', async () => {
      try {
        executeStub.resolves([
          [{
            id: 1,
            name: 'Test User',
            email: 'test@example.com',
          }],
          [],
        ] as any)

        const result = await getUserById(1)

        expect(result).to.deep.equal({
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        })
      } catch (error) {
        throw error
      }
    })

    it('should reject when the user does not exist', async () => {
      executeStub.resolves([[], []] as any)

      try {
        await getUserById(99)
        expect.fail('Expected user lookup to fail')
      } catch (error) {
        expect(error).to.be.instanceOf(AuthError)
        expect((error as Error).message).to.equal('User not found')
      }
    })
  })
})
