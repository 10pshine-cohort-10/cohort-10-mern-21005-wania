import { Router } from 'express'
import {
  signup,
  login,
  getCurrentUser,
  logout,
  changePassword,
} from '../controllers/authController'
import { checkLoginAttempts } from '../middleware/loginAttemptMiddleware'
import { authenticateToken } from '../middleware/authMiddleware'
import { checkPasswordChangeAttempts } from '../middleware/passwordChangeAttemptMiddleware'

const router = Router()

router.post('/signup', signup)
router.post('/login', checkLoginAttempts, login)
router.get('/me', authenticateToken, getCurrentUser)

router.patch(
  '/change-password',
  authenticateToken,
  checkPasswordChangeAttempts,
  changePassword,
)

router.post('/logout', logout)

export default router
