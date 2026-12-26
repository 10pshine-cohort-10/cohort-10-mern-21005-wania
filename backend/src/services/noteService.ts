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
}

export const getNotes = async (userId: number, page: number) => {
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
}

export const getTrashNotes = async (userId: number, page: number) => {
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
}

export const updateNote = async (
  userId: number,
  noteId: number,
  note: NoteData,
) => {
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
}

export const toggleFavourite = async (
  userId: number,
  noteId: number,
  favourite: boolean,
) => {
  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE notes SET favourite = ?
     WHERE id = ? AND user_id = ? AND deleted = FALSE`,
    [favourite, noteId, userId],
  )

  return result.affectedRows
}

export const togglePin = async (
  userId: number,
  noteId: number,
  pinned: boolean,
) => {
  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE notes SET pinned = ?
     WHERE id = ? AND user_id = ? AND deleted = FALSE`,
    [pinned, noteId, userId],
  )

  return result.affectedRows
}

export const deleteNote = async (userId: number, noteId: number) => {
  const trashToken = randomUUID()

  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE notes
     SET deleted = TRUE,
         trash_token = ?,
         favourite = FALSE,
         pinned = FALSE
     WHERE id = ? AND user_id = ? AND deleted = FALSE`,
    [trashToken, noteId, userId],
  )

  return {
    affectedRows: result.affectedRows,
    trashToken: result.affectedRows > 0 ? trashToken : null,
  }
}

export const restoreNote = async (
  userId: number,
  noteId: number,
  trashToken: string,
) => {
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
}

export const permanentlyDeleteNote = async (
  userId: number,
  noteId: number,
  trashToken: string,
) => {
  const [result] = await db.execute<ResultSetHeader>(
    `DELETE FROM notes
     WHERE id = ?
       AND user_id = ?
       AND deleted = TRUE
       AND trash_token = ?`,
    [noteId, userId, trashToken],
  )

  return result.affectedRows
}
