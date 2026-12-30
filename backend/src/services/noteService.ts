import { randomUUID } from 'crypto'
import { ResultSetHeader, RowDataPacket } from 'mysql2'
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
  updated_at: Date
  version: number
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

const isActiveNote = async (userId: number, noteId: number) => {
  try {
    const [notes] = await db.execute<RowDataPacket[]>(
      `SELECT id FROM notes
       WHERE id = ? AND user_id = ? AND deleted = FALSE`,
      [noteId, userId],
    )

    return notes.length > 0
  } catch (error) {
    throw error
  }
}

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

export const getNotes = async (userId: number, page: number) => {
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

export const getTrashNotes = async (userId: number, page: number) => {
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
  version: number,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET title = ?, content = ?, tag = ?, color = ?,
           paper_style = ?, version = version + 1
       WHERE id = ? AND user_id = ?
         AND deleted = FALSE AND version = ?`,
      [
        note.title,
        note.content,
        note.tag,
        note.color,
        note.paperStyle,
        noteId,
        userId,
        version,
      ],
    )

    return {
      affectedRows: result.affectedRows,
      noteFound:
        result.affectedRows > 0 || await isActiveNote(userId, noteId),
    }
  } catch (error) {
    throw error
  }
}

export const toggleFavourite = async (
  userId: number,
  noteId: number,
  favourite: boolean,
  version: number,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET favourite = ?, version = version + 1
       WHERE id = ? AND user_id = ?
         AND deleted = FALSE AND version = ?`,
      [favourite, noteId, userId, version],
    )

    return {
      affectedRows: result.affectedRows,
      noteFound:
        result.affectedRows > 0 || await isActiveNote(userId, noteId),
    }
  } catch (error) {
    throw error
  }
}

export const togglePin = async (
  userId: number,
  noteId: number,
  pinned: boolean,
  version: number,
) => {
  try {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET pinned = ?, version = version + 1
       WHERE id = ? AND user_id = ?
         AND deleted = FALSE AND version = ?`,
      [pinned, noteId, userId, version],
    )

    return {
      affectedRows: result.affectedRows,
      noteFound:
        result.affectedRows > 0 || await isActiveNote(userId, noteId),
    }
  } catch (error) {
    throw error
  }
}

export const deleteNote = async (
  userId: number,
  noteId: number,
  version: number,
) => {
  try {
    const trashToken = randomUUID()

    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE notes
       SET deleted = TRUE,
           trash_token = ?,
           favourite = FALSE,
           pinned = FALSE,
           version = version + 1
       WHERE id = ? AND user_id = ?
         AND deleted = FALSE AND version = ?`,
      [trashToken, noteId, userId, version],
    )

    return {
      affectedRows: result.affectedRows,
      trashToken: result.affectedRows > 0 ? trashToken : null,
      noteFound:
        result.affectedRows > 0 || await isActiveNote(userId, noteId),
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
       SET deleted = FALSE,
           trash_token = NULL,
           version = version + 1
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
