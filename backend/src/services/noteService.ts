
import { randomUUID } from 'crypto'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import type { PoolConnection } from 'mysql2/promise'
import db from '../config/notesDatabase'

export type Note = RowDataPacket & {
  id: number
  user_id: number
  title: string
  content: string
  tag: string
  color: string
  paper_style: string
  favourite: boolean
  pinned: boolean
  deleted: boolean
  trash_token: string | null
  delete_request_id: string | null
  created_at: Date
  updated_at: Date
}

export type NoteData = {
  title: string
  content: string
  tag: string
  color: string
  paperStyle: string
}

type NoteDeleteStateRow = RowDataPacket & {
  deleted: boolean | number
  trash_token: string | null
  delete_request_id: string | null
}

type DeleteRequestRow = RowDataPacket & {
  id: number
}

const normalizeNotes = (notes: Note[]): Note[] =>
  notes.map((note) => ({
    ...note,
    favourite: Boolean(note.favourite),
    pinned: Boolean(note.pinned),
    deleted: Boolean(note.deleted),
  }))

export const createNote = async (userId: number, note: NoteData) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO notes
      (user_id, title, content, tag, color, paper_style)
      VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        note.title,
        note.content,
        note.tag,
        note.color,
        note.paperStyle,
      ],
    )

    return result.insertId
  } catch (error) {
    throw error
  }
}

export const getNotes = async (
  userId: number,
  page: number,
) => {
  try {
    const limit = 20
    const offset = (page - 1) * limit

    const [notes] = await db.execute<Note[]>(
      `SELECT * FROM notes
       WHERE user_id = ? AND deleted = FALSE
       ORDER BY updated_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset],
    )

    return normalizeNotes(notes)
  } catch (error) {
    throw error
  }
}

export const getTrashNotes = async (
  userId: number,
  page: number,
) => {
  try {
    const limit = 20
    const offset = (page - 1) * limit

    const [notes] = await db.execute<Note[]>(
      `SELECT * FROM notes
       WHERE user_id = ? AND deleted = TRUE
       ORDER BY updated_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset],
    )

    return normalizeNotes(notes)
  } catch (error) {
    throw error
  }
}

export const updateNote = async (
  userId: number,
  noteId: number,
  note: NoteData,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET title = ?, content = ?, tag = ?, color = ?, paper_style = ?
       WHERE id = ? AND user_id = ? AND deleted = FALSE`,
      [
        note.title,
        note.content,
        note.tag,
        note.color,
        note.paperStyle,
        noteId,
        userId,
      ],
    )

    return result.affectedRows
  } catch (error) {
    throw error
  }
}

export const toggleFavourite = async (
  userId: number,
  noteId: number,
  favourite: boolean,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes SET favourite = ?
       WHERE id = ? AND user_id = ? AND deleted = FALSE`,
      [favourite, noteId, userId],
    )

    return result.affectedRows
  } catch (error) {
    throw error
  }
}

export const togglePin = async (
  userId: number,
  noteId: number,
  pinned: boolean,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes SET pinned = ?
       WHERE id = ? AND user_id = ? AND deleted = FALSE`,
      [pinned, noteId, userId],
    )

    return result.affectedRows
  } catch (error) {
    throw error
  }
}

export const deleteNote = async (
  userId: number,
  noteId: number,
  deleteRequestId: string,
) => {
  let connection: PoolConnection | undefined

  try {
    connection = await db.getConnection()

    await connection.beginTransaction()

    const [notes] = await connection.execute<NoteDeleteStateRow[]>(
      `SELECT deleted, trash_token, delete_request_id
       FROM notes
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [noteId, userId],
    )

    if (notes.length === 0) {
      await connection.rollback()
      return { affectedRows: 0, trashToken: null }
    }

    const note = notes[0]

    const [requests] = await connection.execute<DeleteRequestRow[]>(
      `SELECT id
       FROM note_delete_requests
       WHERE user_id = ? AND note_id = ? AND request_id = ?`,
      [userId, noteId, deleteRequestId],
    )

    if (requests.length > 0) {
      if (
        Boolean(note.deleted) &&
        note.delete_request_id === deleteRequestId
      ) {
        await connection.commit()

        return {
          affectedRows: 1,
          trashToken: note.trash_token,
        }
      }

      await connection.rollback()
      return { affectedRows: 0, trashToken: null }
    }

    if (Boolean(note.deleted)) {
      await connection.execute(
        `INSERT INTO note_delete_requests
         (user_id, note_id, request_id)
         VALUES (?, ?, ?)`,
        [userId, noteId, deleteRequestId],
      )

      await connection.commit()
      return { affectedRows: 0, trashToken: null }
    }

    await connection.execute(
      `INSERT INTO note_delete_requests
       (user_id, note_id, request_id)
       VALUES (?, ?, ?)`,
      [userId, noteId, deleteRequestId],
    )

    const trashToken = randomUUID()

    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE notes
       SET deleted = TRUE,
           trash_token = ?,
           delete_request_id = ?,
           favourite = FALSE,
           pinned = FALSE
       WHERE id = ? AND user_id = ? AND deleted = FALSE`,
      [trashToken, deleteRequestId, noteId, userId],
    )

    await connection.commit()

    return {
      affectedRows: result.affectedRows,
      trashToken: result.affectedRows > 0 ? trashToken : null,
    }
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback()
      } catch {
        // Keep the original error.
      }
    }

    throw error
  } finally {
    connection?.release()
  }
}

export const restoreNote = async (
  userId: number,
  noteId: number,
  trashToken: string,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET deleted = FALSE, trash_token = NULL
       WHERE id = ?
         AND user_id = ?
         AND deleted = TRUE
         AND trash_token = ?`,
      [noteId, userId, trashToken],
    )

    return result.affectedRows
  } catch (error) {
    throw error
  }
}

export const permanentlyDeleteNote = async (
  userId: number,
  noteId: number,
  trashToken: string,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `DELETE FROM notes
       WHERE id = ?
         AND user_id = ?
         AND deleted = TRUE
         AND trash_token = ?`,
      [noteId, userId, trashToken],
    )

    return result.affectedRows
  } catch (error) {
    throw error
  }
}
