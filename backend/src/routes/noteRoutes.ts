import { Router } from 'express'
import { authenticateToken } from '../middleware/authMiddleware'
import {
  createNote,
  getNotes,
  getTrashNotes,
  updateNote,
  toggleFavourite,
  togglePin,
  deleteNote,
  restoreNote,
  permanentlyDeleteNote,
} from '../controllers/noteController'

const router = Router()

router.use(authenticateToken)

router.post('/', createNote)
router.get('/', getNotes)
router.get('/trash', getTrashNotes)
router.put('/:id', updateNote)
router.patch('/:id/favourite', toggleFavourite)
router.patch('/:id/pin', togglePin)
router.patch('/:id/restore', restoreNote)
router.delete('/:id', deleteNote)
router.delete('/:id/permanent', permanentlyDeleteNote)

export default router
