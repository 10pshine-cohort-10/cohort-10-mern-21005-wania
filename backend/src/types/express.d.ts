declare global {
  namespace Express {
    interface Request {
      userId?: number
      tokenVersion?: number
    }
  }
}

export {}