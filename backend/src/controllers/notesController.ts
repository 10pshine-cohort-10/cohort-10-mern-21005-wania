import { Request, Response } from 'express'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import { PoolConnection } from 'mysql2/promise'
import db from '../config/database'

interface Note extends RowDataPacket {
  id: number
  user_id: number
  title: string
  content: string | null
  created_at: Date
  updated_at: Date
}

interface UserStorageRow extends RowDataPacket {
  totalSize: string | number
}

const MAX_NOTE_SIZE = 100 * 1024
const MAX_USER_STORAGE = 5 * 1024 * 1024

type NoteRequestBody = {
  title?: unknown
  content?: unknown
}

// Keeps writes from the same user in order before they request DB connections.
const userWriteQueues = new Map<number, Promise<void>>()

const withUserWriteLock = async <T>(
  userId: number,
  operation: () => Promise<T>,
): Promise<T> => {
  const previous = userWriteQueues.get(userId) ?? Promise.resolve()

  let release!: () => void

  const current = new Promise<void>((resolve) => {
    release = resolve
  })

  const queueEntry = previous.then(() => current)

  userWriteQueues.set(userId, queueEntry)

  await previous

  try {
    return await operation()
  } finally {
    release()

    if (userWriteQueues.get(userId) === queueEntry) {
      userWriteQueues.delete(userId)
    }
  }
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

const lockUser = async (
  connection: PoolConnection,
  userId: number,
): Promise<boolean> => {
  const [users] = await connection.execute<RowDataPacket[]>(
    'SELECT id FROM users WHERE id = ? FOR UPDATE',
    [userId],
  )

  return users.length > 0
}

const getUserStorage = async (
  connection: PoolConnection,
  userId: number,
  excludeNoteId?: number,
): Promise<number> => {
  try {
    const query = excludeNoteId === undefined
      ? 'SELECT COALESCE(SUM(OCTET_LENGTH(content)), 0) AS totalSize FROM notes WHERE user_id = ?'
      : 'SELECT COALESCE(SUM(OCTET_LENGTH(content)), 0) AS totalSize FROM notes WHERE user_id = ? AND id != ?'

    const values = excludeNoteId === undefined
      ? [userId]
      : [userId, excludeNoteId]

    const [rows] = await connection.execute<UserStorageRow[]>(
      query,
      values,
    )

    return Number(rows[0].totalSize)
  } catch (error) {
    throw error
  }
}

export const getNotes = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const page = Number(req.query.page ?? 1)
  const limit = Number(req.query.limit ?? 20)

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    return res.status(400).json({
      message: 'Invalid page or limit. Limit must be between 1 and 50.',
    })
  }

  const offset = (page - 1) * limit

  if (!Number.isSafeInteger(offset)) {
    return res.status(400).json({ message: 'Invalid page number.' })
  }

  try {
    const [notes] = await db.execute<Note[]>(
      'SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?',
      [userId, limit + 1, offset],
    )

    const hasMore = notes.length > limit

    return res.status(200).json({
      notes: notes.slice(0, limit),
      pagination: {
        page,
        limit,
        hasMore,
      },
    })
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

export const createNote = async (
  req: Request<Record<string, string>, unknown, NoteRequestBody>,
  res: Response,
) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const { title, content } = req.body ?? {}

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 255 ||
    (content !== undefined &&
      (typeof content !== 'string' ||
        Buffer.byteLength(content, 'utf8') > MAX_NOTE_SIZE))
  ) {
    return res.status(400).json({
      message: 'A valid title and content are required.',
    })
  }

  const noteContent = content ?? ''

  return withUserWriteLock(userId, async () => {
    let connection: PoolConnection | undefined

    try {
      connection = await db.getConnection()
      await connection.beginTransaction()

      const userExists = await lockUser(connection, userId)

      if (!userExists) {
        await connection.rollback()
        return res.status(401).json({ message: 'Please log in first.' })
      }

      const currentStorage = await getUserStorage(connection, userId)
      const newStorage = currentStorage +
        Buffer.byteLength(noteContent, 'utf8')

      if (newStorage > MAX_USER_STORAGE) {
        await connection.rollback()
        return res.status(400).json({
          message: 'Your 5 MB note storage limit has been reached.',
        })
      }

      const [result] = await connection.execute<ResultSetHeader>(
        'INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)',
        [userId, title.trim(), noteContent],
      )

      await connection.commit()

      return res.status(201).json({
        message: 'Note created successfully.',
        noteId: result.insertId,
      })
    } catch {
      if (connection) {
        try {
          await connection.rollback()
        } catch {
          // Keep the original JSON error response if rollback fails.
        }
      }

      return res.status(500).json({ message: 'Failed to create note.' })
    } finally {
      connection?.release()
    }
  })
}

export const updateNote = async (
  req: Request<Record<string, string>, unknown, NoteRequestBody>,
  res: Response,
) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const noteId = getNoteId(req, res)
  if (noteId === null) return

  const { title, content } = req.body ?? {}

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 255 ||
    typeof content !== 'string' ||
    Buffer.byteLength(content, 'utf8') > MAX_NOTE_SIZE
  ) {
    return res.status(400).json({
      message: 'A valid title and content are required.',
    })
  }

  return withUserWriteLock(userId, async () => {
    let connection: PoolConnection | undefined

    try {
      connection = await db.getConnection()
      await connection.beginTransaction()

      const userExists = await lockUser(connection, userId)

      if (!userExists) {
        await connection.rollback()
        return res.status(401).json({ message: 'Please log in first.' })
      }

      const [existingNotes] = await connection.execute<Note[]>(
        'SELECT id FROM notes WHERE id = ? AND user_id = ?',
        [noteId, userId],
      )

      if (existingNotes.length === 0) {
        await connection.rollback()
        return res.status(404).json({ message: 'Note not found.' })
      }

      const currentStorage = await getUserStorage(
        connection,
        userId,
        noteId,
      )

      const newStorage = currentStorage +
        Buffer.byteLength(content, 'utf8')

      if (newStorage > MAX_USER_STORAGE) {
        await connection.rollback()
        return res.status(400).json({
          message: 'Your 5 MB note storage limit has been reached.',
        })
      }

      const [result] = await connection.execute<ResultSetHeader>(
        'UPDATE notes SET title = ?, content = ? WHERE id = ? AND user_id = ?',
        [title.trim(), content, noteId, userId],
      )

      if (result.affectedRows === 0) {
        await connection.rollback()
        return res.status(404).json({ message: 'Note not found.' })
      }

      await connection.commit()

      return res.status(200).json({
        message: 'Note updated successfully.',
      })
    } catch {
      if (connection) {
        try {
          await connection.rollback()
        } catch {
          // Keep the original JSON error response if rollback fails.
        }
      }

      return res.status(500).json({ message: 'Failed to update note.' })
    } finally {
      connection?.release()
    }
  })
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
