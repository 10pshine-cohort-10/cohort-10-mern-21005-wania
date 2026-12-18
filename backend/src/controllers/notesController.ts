import { Request, Response } from 'express'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import { PoolConnection } from 'mysql2/promise'
import { notesDb } from '../config/database'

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

type NoteRequestBody = {
  title?: unknown
  content?: unknown
}

type TransactionResponse = {
  status: number
  body: Record<string, unknown>
}

const MAX_NOTE_SIZE = 100 * 1024
const MAX_USER_STORAGE = 5 * 1024 * 1024
const MAX_USER_NOTES = 1000
const MAX_NOTE_ID = 2147483647

const activeNoteWrites = new Set<number>()

const withUserWriteLock = async <T>(
  userId: number,
  operation: () => Promise<T>,
): Promise<{ acquired: boolean; value?: T }> => {
  if (activeNoteWrites.has(userId)) {
    return { acquired: false }
  }

  activeNoteWrites.add(userId)

  try {
    const value = await operation()
    return { acquired: true, value }
  } finally {
    activeNoteWrites.delete(userId)
  }
}

const withTransaction = async (
  operation: (connection: PoolConnection) => Promise<TransactionResponse>,
): Promise<TransactionResponse> => {
  let connection: PoolConnection | undefined
  let transactionStarted = false
  let connectionDestroyed = false

  try {
    connection = await notesDb.getConnection()

    await connection.beginTransaction()
    transactionStarted = true

    const result = await operation(connection)

    if (result.status >= 400) {
      try {
        await connection.rollback()
        transactionStarted = false
      } catch {
        connectionDestroyed = true
        connection.destroy()
      }

      return result
    }

    await connection.commit()
    transactionStarted = false

    return result
  } catch (error) {
    if (transactionStarted && connection && !connectionDestroyed) {
      try {
        await connection.rollback()
        transactionStarted = false
      } catch {
        connectionDestroyed = true
        connection.destroy()
      }
    }

    throw error
  } finally {
    if (connection && !connectionDestroyed) {
      connection.release()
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
  const rawNoteId = req.params.id

  if (
    typeof rawNoteId !== 'string' ||
    !/^\d+$/.test(rawNoteId)
  ) {
    res.status(400).json({ message: 'Invalid note ID.' })
    return null
  }

  const noteId = Number(rawNoteId)

  if (
    !Number.isSafeInteger(noteId) ||
    noteId <= 0 ||
    noteId > MAX_NOTE_ID
  ) {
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

const getUserNoteCount = async (
  connection: PoolConnection,
  userId: number,
): Promise<number> => {
  const [notes] = await connection.execute<RowDataPacket[]>(
    'SELECT id FROM notes WHERE user_id = ? LIMIT ?',
    [userId, MAX_USER_NOTES + 1],
  )

  return notes.length
}

const getUserStorage = async (
  connection: PoolConnection,
  userId: number,
  excludeNoteId?: number,
): Promise<number> => {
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
}

const getWriteErrorResponse = (
  res: Response,
  action: 'create' | 'update',
) => {
  const message = action === 'create'
    ? 'Failed to create note.'
    : 'Failed to update note.'

  return res.status(500).json({ message })
}

const getWriteConflictResponse = (res: Response) => {
  return res.status(429).json({
    message: 'Another note operation is in progress. Please try again.',
  })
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
    const [notes] = await notesDb.execute<Note[]>(
      'SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?',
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
    const [notes] = await notesDb.execute<Note[]>(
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

  const trimmedTitle = typeof title === 'string' ? title.trim() : ''

  if (
    typeof title !== 'string' ||
    !trimmedTitle ||
    [...trimmedTitle].length > 255 ||
    (content !== undefined &&
      (typeof content !== 'string' ||
        Buffer.byteLength(content, 'utf8') > MAX_NOTE_SIZE))
  ) {
    return res.status(400).json({
      message: 'A valid title and content are required.',
    })
  }

  const noteContent = typeof content === 'string' ? content : ''

  try {
    const writeResult = await withUserWriteLock(userId, async () => {
      return withTransaction(
        async (connection): Promise<TransactionResponse> => {
          const userExists = await lockUser(connection, userId)

          if (!userExists) {
            return {
              status: 401,
              body: { message: 'Please log in first.' },
            }
          }

          const noteCount = await getUserNoteCount(connection, userId)

          if (noteCount >= MAX_USER_NOTES) {
            return {
              status: 400,
              body: { message: 'Your 1,000-note limit has been reached.' },
            }
          }

          const currentStorage = await getUserStorage(
            connection,
            userId,
          )

          const newStorage = currentStorage +
            Buffer.byteLength(noteContent, 'utf8')

          if (newStorage > MAX_USER_STORAGE) {
            return {
              status: 400,
              body: { message: 'Your 5 MB note storage limit has been reached.' },
            }
          }

          const [insertResult] = await connection.execute<ResultSetHeader>(
            'INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)',
            [userId, trimmedTitle, noteContent],
          )

          return {
            status: 201,
            body: {
              message: 'Note created successfully.',
              noteId: insertResult.insertId,
            },
          }
        },
      )
    })

    if (!writeResult.acquired) {
      return getWriteConflictResponse(res)
    }

    return res.status(writeResult.value!.status).json(writeResult.value!.body)
  } catch {
    return getWriteErrorResponse(res, 'create')
  }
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

  const trimmedTitle = typeof title === 'string' ? title.trim() : ''

  if (
    typeof title !== 'string' ||
    !trimmedTitle ||
    [...trimmedTitle].length > 255 ||
    typeof content !== 'string' ||
    Buffer.byteLength(content, 'utf8') > MAX_NOTE_SIZE
  ) {
    return res.status(400).json({
      message: 'A valid title and content are required.',
    })
  }

  try {
    const writeResult = await withUserWriteLock(userId, async () => {
      return withTransaction(
        async (connection): Promise<TransactionResponse> => {
          const userExists = await lockUser(connection, userId)

          if (!userExists) {
            return {
              status: 401,
              body: { message: 'Please log in first.' },
            }
          }

          const [existingNotes] = await connection.execute<Note[]>(
            'SELECT id FROM notes WHERE id = ? AND user_id = ?',
            [noteId, userId],
          )

          if (existingNotes.length === 0) {
            return {
              status: 404,
              body: { message: 'Note not found.' },
            }
          }

          const noteCount = await getUserNoteCount(connection, userId)

          if (noteCount > MAX_USER_NOTES) {
            return {
              status: 400,
              body: {
                message: 'Your account exceeds the 1,000-note limit. Delete some notes before updating.',
              },
            }
          }

          const currentStorage = await getUserStorage(
            connection,
            userId,
            noteId,
          )

          const newStorage = currentStorage +
            Buffer.byteLength(content, 'utf8')

          if (newStorage > MAX_USER_STORAGE) {
            return {
              status: 400,
              body: { message: 'Your 5 MB note storage limit has been reached.' },
            }
          }

          const [updateResult] = await connection.execute<ResultSetHeader>(
            'UPDATE notes SET title = ?, content = ? WHERE id = ? AND user_id = ?',
            [trimmedTitle, content, noteId, userId],
          )

          if (updateResult.affectedRows === 0) {
            return {
              status: 404,
              body: { message: 'Note not found.' },
            }
          }

          return {
            status: 200,
            body: { message: 'Note updated successfully.' },
          }
        },
      )
    })

    if (!writeResult.acquired) {
      return getWriteConflictResponse(res)
    }

    return res.status(writeResult.value!.status).json(writeResult.value!.body)
  } catch {
    return getWriteErrorResponse(res, 'update')
  }
}

export const deleteNote = async (req: Request, res: Response) => {
  const userId = getUserId(req, res)
  if (userId === null) return

  const noteId = getNoteId(req, res)
  if (noteId === null) return

  try {
    const writeResult = await withUserWriteLock(userId, async () => {
      const [result] = await notesDb.execute<ResultSetHeader>(
        'DELETE FROM notes WHERE id = ? AND user_id = ?',
        [noteId, userId],
      )

      if (result.affectedRows === 0) {
        return {
          status: 404,
          body: { message: 'Note not found.' },
        }
      }

      return {
        status: 200,
        body: { message: 'Note deleted successfully.' },
      }
    })

    if (!writeResult.acquired) {
      return getWriteConflictResponse(res)
    }

    return res.status(writeResult.value!.status).json(writeResult.value!.body)
  } catch {
    return res.status(500).json({ message: 'Failed to delete note.' })
  }
}
