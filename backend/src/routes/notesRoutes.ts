import { Router } from 'express'
import {
  getNotes,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
} from '../controllers/notesController'
import { authenticateToken } from '../middleware/authMiddleware'

const router = Router()

router.use(authenticateToken)

router.get('/', getNotes)
router.get('/:id', getNoteById)
router.post('/', createNote)
router.put('/:id', updateNote)
router.delete('/:id', deleteNote)

export default router
