import { Request, Response } from 'express'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import db from '../config/database'

interface Note extends RowDataPacket {
  id: number
  user_id: number
  title: string
  content: string | null
  created_at: Date
  updated_at: Date
}

const getUserId = (req: Request, res: Response) => {
  if (!req.userId) {
    res.status(401).json({ message: 'Please log in first.' })
    return null
  }

  return req.userId
}

const getNoteId = (req: Request, res: Response) => {
  const noteId = Number(req.params.id)

  if (!Number.isInteger(noteId) || noteId <= 0) {
    res.status(400).json({ message: 'Invalid note ID.' })
    return null
  }

  return noteId
}

export const getNotes = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  try {
    const [notes] = await db.execute<Note[]>(
      'SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC',
      [userId],
    )

    return res.status(200).json({ notes })
  } catch {
    return res.status(500).json({ message: 'Failed to fetch notes.' })
  }
}

export const getNoteById = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const noteId = getNoteId(req, res)
  if (noteId === null) return

  try {
    const [notes] = await db.execute<Note[]>(
      'SELECT * FROM notes WHERE id = ? AND user_id = ?',
      [noteId, userId],
    )

    if (notes.length === 0) {
      return res.status(404).json({ message: 'Note not found.' })
    }

    return res.status(200).json({ note: notes[0] })
  } catch {
    return res.status(500).json({ message: 'Failed to fetch note.' })
  }
}

export const createNote = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const { title, content } = req.body ?? {}

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 255 ||
    (content !== undefined && typeof content !== 'string')
  ) {
    return res.status(400).json({
      message: 'A valid title and content are required.',
    })
  }

  try {
    const [result] = await db.execute<ResultSetHeader>(
      'INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)',
      [userId, title.trim(), content ?? ''],
    )

    return res.status(201).json({
      message: 'Note created successfully.',
      noteId: result.insertId,
    })
  } catch {
    return res.status(500).json({ message: 'Failed to create note.' })
  }
}

export const updateNote = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const noteId = getNoteId(req, res)
  if (noteId === null) return

  const { title, content } = req.body ?? {}

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 255 ||
    typeof content !== 'string'
  ) {
    return res.status(400).json({
      message: 'A valid title and content are required.',
    })
  }

  try {
    const [result] = await db.execute<ResultSetHeader>(
      'UPDATE notes SET title = ?, content = ? WHERE id = ? AND user_id = ?',
      [title.trim(), content, noteId, userId],
    )

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Note not found.' })
    }

    return res.status(200).json({
      message: 'Note updated successfully.',
    })
  } catch {
    return res.status(500).json({ message: 'Failed to update note.' })
  }
}

export const deleteNote = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const noteId = getNoteId(req, res)
  if (noteId === null) return

  try {
    const [result] = await db.execute<ResultSetHeader>(
      'DELETE FROM notes WHERE id = ? AND user_id = ?',
      [noteId, userId],
    )

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Note not found.' })
    }

    return res.status(200).json({
      message: 'Note deleted successfully.',
    })
  } catch {
    return res.status(500).json({ message: 'Failed to delete note.' })
  }
}
