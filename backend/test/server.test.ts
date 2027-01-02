import { describe, it, beforeEach, afterEach } from 'mocha'
import { expect } from 'chai'
import sinon from 'sinon'
import proxyquire from 'proxyquire'

describe('Server', () => {
  let app: {
    disable: sinon.SinonStub
    use: sinon.SinonStub
    get: sinon.SinonStub
    listen: sinon.SinonStub
  }

  let authDbStub: sinon.SinonStub
  let notesDbStub: sinon.SinonStub

  let authConnection: {
    release: sinon.SinonStub
  }

  let notesConnection: {
    release: sinon.SinonStub
  }

  let expressStub: sinon.SinonStub & {
    json: sinon.SinonStub
  }

  let jsonMiddleware: sinon.SinonStub

  let requestLoggerStub: sinon.SinonStub
  let errorHandlerStub: sinon.SinonStub
  let authRoutesStub: object
  let noteRoutesStub: object

  let infoStub: sinon.SinonStub
  let errorStub: sinon.SinonStub
  let exitStub: sinon.SinonStub

  beforeEach(() => {
    app = {
      disable: sinon.stub(),
      use: sinon.stub(),
      get: sinon.stub(),
      listen: sinon.stub(),
    }

    authConnection = {
      release: sinon.stub(),
    }

    notesConnection = {
      release: sinon.stub(),
    }

    authDbStub = sinon.stub().resolves(authConnection)
    notesDbStub = sinon.stub().resolves(notesConnection)

    jsonMiddleware = sinon.stub()

    expressStub = sinon.stub().returns(app) as sinon.SinonStub & {
      json: sinon.SinonStub
    }

    expressStub.json = sinon.stub().returns(jsonMiddleware)

    requestLoggerStub = sinon.stub()
    errorHandlerStub = sinon.stub()

    authRoutesStub = {}
    noteRoutesStub = {}

    infoStub = sinon.stub()
    errorStub = sinon.stub()

    exitStub = sinon.stub(process, 'exit')
    exitStub.callsFake(() => undefined as never)
  })

  afterEach(() => {
    sinon.restore()
  })

  const loadServer = () => {
    proxyquire.noCallThru()
    proxyquire.noPreserveCache()

    proxyquire('../src/server', {
      'dotenv/config': {},
      './config/jwtConfig': {},

      express: expressStub,

      './config/database': {
        __esModule: true,
        default: {
          getConnection: authDbStub,
        },
      },

      './config/notesDatabase': {
        __esModule: true,
        default: {
          getConnection: notesDbStub,
        },
      },

      './routes/authRoutes': {
        __esModule: true,
        default: authRoutesStub,
      },

      './routes/noteRoutes': {
        __esModule: true,
        default: noteRoutesStub,
      },

      './middleware/requestLogger': {
        __esModule: true,
        default: requestLoggerStub,
      },

      './config/logger': {
        __esModule: true,
        default: {
          info: infoStub,
          error: errorStub,
        },
      },

      './middleware/errorHandler': {
        __esModule: true,
        default: errorHandlerStub,
      },
    })
  }

  it('should configure Express middleware and routes', async () => {
    loadServer()

    await new Promise<void>((resolve) => setImmediate(resolve))

    expect(app.disable.calledWith('x-powered-by')).to.equal(true)
    expect(app.use.calledWith(requestLoggerStub)).to.equal(true)
    expect(app.use.calledWith(jsonMiddleware)).to.equal(true)

    expect(
      app.use.calledWith('/api/auth', authRoutesStub),
    ).to.equal(true)

    expect(
      app.use.calledWith('/api/notes', noteRoutesStub),
    ).to.equal(true)

    expect(app.use.lastCall.args[0]).to.equal(errorHandlerStub)
  })

  it('should return the backend health message', async () => {
    loadServer()

    await new Promise<void>((resolve) => setImmediate(resolve))

    const healthHandler = app.get.firstCall.args[1] as (
      req: unknown,
      res: { json: (data: unknown) => void },
    ) => void

    const response = {
      json: sinon.stub(),
    }

    healthHandler({}, response)

    expect(
      response.json.calledWith({
        message: 'Backend is running',
      }),
    ).to.equal(true)
  })

  it('should connect to both databases and start the server', async () => {
    loadServer()

    await new Promise<void>((resolve) => setImmediate(resolve))

    const port = Number(process.env.PORT) || 5000

    expect(authDbStub.calledOnce).to.equal(true)
    expect(notesDbStub.calledOnce).to.equal(true)

    expect(authConnection.release.calledOnce).to.equal(true)
    expect(notesConnection.release.calledOnce).to.equal(true)

    expect(app.listen.calledWith(port)).to.equal(true)
  })

  it('should handle authentication database connection failure', async () => {
    authDbStub.rejects(
      new Error('Authentication database unavailable'),
    )

    loadServer()

    await new Promise<void>((resolve) => setImmediate(resolve))

    expect(errorStub.calledOnce).to.equal(true)
    expect(exitStub.calledWith(1)).to.equal(true)
    expect(app.listen.called).to.equal(false)
  })

  it('should handle notes database connection failure', async () => {
    notesDbStub.rejects(
      new Error('Notes database unavailable'),
    )

    loadServer()

    await new Promise<void>((resolve) => setImmediate(resolve))

    expect(authConnection.release.calledOnce).to.equal(true)
    expect(errorStub.calledOnce).to.equal(true)
    expect(exitStub.calledWith(1)).to.equal(true)
    expect(app.listen.called).to.equal(false)
  })
})
