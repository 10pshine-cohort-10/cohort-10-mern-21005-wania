import { describe, it, beforeEach, afterEach } from 'mocha'
import { expect } from 'chai'
import sinon from 'sinon'
import proxyquire from 'proxyquire'

describe('Authentication Controller', () => {
  let signupUserStub: sinon.SinonStub
  let loginUserStub: sinon.SinonStub
  let getUserByIdStub: sinon.SinonStub
  let infoStub: sinon.SinonStub
  let errorStub: sinon.SinonStub
  let signup: any
  let login: any
  let getCurrentUser: any
  let AuthError: any

  const createResponse = () => {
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

    return res
  }

  beforeEach(() => {
    signupUserStub = sinon.stub()
    loginUserStub = sinon.stub()
    getUserByIdStub = sinon.stub()
    infoStub = sinon.stub()
    errorStub = sinon.stub()

    AuthError = class AuthError extends Error {}

    const controller = proxyquire('../src/controllers/authController', {
      '../services/authService': {
        AuthError,
        signupUser: signupUserStub,
        loginUser: loginUserStub,
        getUserById: getUserByIdStub,
      },
      '../config/logger': {
        default: {
          info: infoStub,
          error: errorStub,
        },
      },
    })

    signup = controller.signup
    login = controller.login
    getCurrentUser = controller.getCurrentUser
  })

  afterEach(() => {
    sinon.restore()
  })

  describe('signup', () => {
    it('should create an account successfully', async () => {
      const user = {
        id: 1,
        name: 'Test User',
        email: 'test@example.com',
      }

      signupUserStub.resolves(user)

      const req: any = {
        body: {
          name: ' Test User ',
          email: ' TEST@EXAMPLE.COM ',
          password: 'password123',
        },
      }

      const res = createResponse()

      await signup(req, res)

      expect(res.statusCode).to.equal(201)
      expect(res.response.user).to.deep.equal(user)
      expect(res.response.message).to.equal(
        'Account created successfully.',
      )
      expect(signupUserStub.firstCall.args[0]).to.deep.equal({
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
      })
    })

    it('should reject missing signup fields', async () => {
      const req: any = {
        body: {
          name: 'Test User',
          email: '',
          password: 'password123',
        },
      }

      const res = createResponse()

      await signup(req, res)

      expect(res.statusCode).to.equal(400)
      expect(res.response.message).to.equal(
        'Please enter your name, email, and password.',
      )
      expect(signupUserStub.called).to.equal(false)
    })

    it('should reject an invalid request body', async () => {
      const req: any = {
        body: [],
      }

      const res = createResponse()

      await signup(req, res)

      expect(res.statusCode).to.equal(400)
      expect(res.response.message).to.equal('Invalid request body')
    })

    it('should reject an already registered email', async () => {
      signupUserStub.rejects(
        new AuthError('Email is already registered'),
      )

      const req: any = {
        body: {
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
        },
      }

      const res = createResponse()

      await signup(req, res)

      expect(res.statusCode).to.equal(400)
      expect(res.response.message).to.equal(
        'This email is already registered.',
      )
    })
  })

  describe('login', () => {
    it('should login successfully', async () => {
      const result = {
        user: {
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        },
        token: 'test-token',
      }

      loginUserStub.resolves(result)

      const req: any = {
        body: {
          email: ' TEST@EXAMPLE.COM ',
          password: 'password123',
        },
      }

      const res = createResponse()

      await login(req, res)

      expect(res.statusCode).to.equal(200)
      expect(res.response.message).to.equal('Login successful.')
      expect(res.response.user).to.deep.equal(result.user)
      expect(res.response.token).to.equal('test-token')
      expect(loginUserStub.firstCall.args[0]).to.deep.equal({
        email: 'test@example.com',
        password: 'password123',
      })
    })

    it('should reject missing login fields', async () => {
      const req: any = {
        body: {
          email: '',
          password: 'password123',
        },
      }

      const res = createResponse()

      await login(req, res)

      expect(res.statusCode).to.equal(400)
      expect(res.response.message).to.equal(
        'Please enter your email and password.',
      )
      expect(loginUserStub.called).to.equal(false)
    })

    it('should reject incorrect credentials', async () => {
      loginUserStub.rejects(
        new AuthError('Invalid email or password'),
      )

      const req: any = {
        body: {
          email: 'test@example.com',
          password: 'wrongpassword',
        },
      }

      const res = createResponse()

      await login(req, res)

      expect(res.statusCode).to.equal(401)
      expect(res.response.message).to.equal(
        'Invalid email or password.',
      )
    })
  })

  describe('getCurrentUser', () => {
    it('should return the current user profile', async () => {
      const user = {
        id: 1,
        name: 'Test User',
        email: 'test@example.com',
      }

      getUserByIdStub.resolves(user)

      const req: any = {
        userId: 1,
      }

      const res = createResponse()

      await getCurrentUser(req, res)

      expect(res.statusCode).to.equal(200)
      expect(res.response.user).to.deep.equal(user)
      expect(getUserByIdStub.calledWith(1)).to.equal(true)
    })

    it('should return 404 when the user does not exist', async () => {
      getUserByIdStub.rejects(
        new AuthError('User not found'),
      )

      const req: any = {
        userId: 99,
      }

      const res = createResponse()

      await getCurrentUser(req, res)

      expect(res.statusCode).to.equal(404)
      expect(res.response.message).to.equal('User not found.')
    })
  })
})
