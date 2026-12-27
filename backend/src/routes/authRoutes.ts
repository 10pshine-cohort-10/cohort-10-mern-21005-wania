import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  signup,
  login,
  getCurrentUser,
} from '../controllers/authController'
import { authenticateToken } from '../middleware/authMiddleware'

const router = Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: {
    message: 'Too many login attempts. Please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
})

router.post('/signup', signup)
router.post('/login', loginLimiter, login)
router.get('/me', authenticateToken, getCurrentUser)

export default router