
import { randomUUID } from 'crypto'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
import db from '../config/database'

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
  try {
    const trashToken = randomUUID()

    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET deleted = TRUE,
           trash_token = ?,
           delete_request_id = ?,
           favourite = FALSE,
           pinned = FALSE
       WHERE id = ?
         AND user_id = ?
         AND deleted = FALSE
         AND (
           delete_request_id IS NULL
           OR delete_request_id <> ?
         )`,
      [
        trashToken,
        deleteRequestId,
        noteId,
        userId,
        deleteRequestId,
      ],
    )

    if (result.affectedRows > 0) {
      return {
        affectedRows: result.affectedRows,
        trashToken,
      }
    }

    const [notes] = await db.execute<RowDataPacket[]>(
      `SELECT trash_token FROM notes
       WHERE id = ?
         AND user_id = ?
         AND deleted = TRUE
         AND delete_request_id = ?`,
      [noteId, userId, deleteRequestId],
    )

    return {
      affectedRows: notes.length,
      trashToken: notes[0]?.trash_token ?? null,
    }
  } catch (error) {
    throw error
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
