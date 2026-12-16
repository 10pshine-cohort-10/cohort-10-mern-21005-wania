import { Request, Response } from 'express'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import db from '../config/notesDatabase'

interface Note extends RowDataPacket {
  id: number
  user_id: number
  title: string
  content: string
  created_at: Date
  updated_at: Date
}

interface NoteCount extends RowDataPacket {
  total: number
}

const getUserId = (req: Request, res: Response): number | null => {
  if (!req.userId) {
    res.status(401).json({ message: 'Authentication required' })
    return null
  }

  return req.userId
}

const isValidBody = (body: unknown): body is Record<string, unknown> => {
  return typeof body === 'object' && body !== null && !Array.isArray(body)
}

export const getNotes = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req, res)
    if (userId === null) return

    const requestedPage = Number(req.query.page) || 1
    const requestedLimit = Number(req.query.limit) || 20

    const page = Math.max(1, Math.floor(requestedPage))
    const limit = Math.min(50, Math.max(1, Math.floor(requestedLimit)))
    const offset = (page - 1) * limit

    const [notes] = await db.execute<Note[]>(
      `SELECT * FROM notes
       WHERE user_id = ?
       ORDER BY updated_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset],
    )

    const [countResult] = await db.execute<NoteCount[]>(
      'SELECT COUNT(*) AS total FROM notes WHERE user_id = ?',
      [userId],
    )

    const totalNotes = Number(countResult[0].total)
    const totalPages = Math.ceil(totalNotes / limit)

    return res.status(200).json({
      notes,
      pagination: {
        page,
        limit,
        totalNotes,
        totalPages,
      },
    })
  } catch (error) {
    console.error('Error fetching notes:', error)
    return res.status(500).json({ message: 'Failed to fetch notes' })
  }
}

export const getNoteById = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req, res)
    if (userId === null) return

    const [notes] = await db.execute<Note[]>(
      'SELECT * FROM notes WHERE id = ? AND user_id = ?',
      [req.params.id, userId],
    )

    const note = notes[0]

    if (!note) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json(note)
  } catch (error) {
    console.error('Error fetching note:', error)
    return res.status(500).json({ message: 'Failed to fetch note' })
  }
}

export const createNote = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req, res)
    if (userId === null) return

    if (!isValidBody(req.body)) {
      return res.status(400).json({ message: 'Invalid request body' })
    }

    const { title, content } = req.body

    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ message: 'Note content is required' })
    }

    const noteTitle = typeof title === 'string' ? title.trim() : ''

    if ([...noteTitle].length > 255) {
      return res.status(400).json({ message: 'Note title cannot exceed 255 characters' })
    }

    const [result] = await db.execute<ResultSetHeader>(
      'INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)',
      [userId, noteTitle, content.trim()],
    )

    return res.status(201).json({
      message: 'Note created successfully',
      noteId: result.insertId,
    })
  } catch (error) {
    console.error('Error creating note:', error)
    return res.status(500).json({ message: 'Failed to create note' })
  }
}

export const updateNote = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req, res)
    if (userId === null) return

    if (!isValidBody(req.body)) {
      return res.status(400).json({ message: 'Invalid request body' })
    }

    const { title, content } = req.body

    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ message: 'Note content is required' })
    }

    const noteTitle = typeof title === 'string' ? title.trim() : ''

    if ([...noteTitle].length > 255) {
      return res.status(400).json({ message: 'Note title cannot exceed 255 characters' })
    }

    const [result] = await db.execute<ResultSetHeader>(
      'UPDATE notes SET title = ?, content = ? WHERE id = ? AND user_id = ?',
      [noteTitle, content.trim(), req.params.id, userId],
    )

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json({ message: 'Note updated successfully' })
  } catch (error) {
    console.error('Error updating note:', error)
    return res.status(500).json({ message: 'Failed to update note' })
  }
}

export const deleteNote = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req, res)
    if (userId === null) return

    const [result] = await db.execute<ResultSetHeader>(
      'DELETE FROM notes WHERE id = ? AND user_id = ?',
      [req.params.id, userId],
    )

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json({ message: 'Note deleted successfully' })
  } catch (error) {
    console.error('Error deleting note:', error)
    return res.status(500).json({ message: 'Failed to delete note' })
  }
}
