
import { Router } from 'express'
import {
  signup,
  login,
  getCurrentUser,
} from '../controllers/authController'
import { checkLoginAttempts } from '../middleware/loginAttemptMiddleware'
import { authenticateToken } from '../middleware/authMiddleware'

const router = Router()

router.post('/signup', signup)
router.post('/login', checkLoginAttempts, login)
router.get('/me', authenticateToken, getCurrentUser)

export default router
