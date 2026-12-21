import { Router } from 'express'
import {
  signup,
  login,
  getCurrentUser,
  logout,
  changePassword,
} from '../controllers/authController'
import { authenticateToken } from '../middleware/authMiddleware'

const router = Router()

router.post('/signup', signup)
router.post('/login', login)
router.get('/me', authenticateToken, getCurrentUser)
router.patch('/change-password', authenticateToken, changePassword)
router.post('/logout', logout)

export default router
