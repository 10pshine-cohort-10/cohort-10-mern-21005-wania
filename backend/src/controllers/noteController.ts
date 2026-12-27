import { Request, Response } from 'express'
import * as noteService from '../services/noteService'

type NoteBody = {
  title: string
  content: string
  tag: string
  color: string
  paperStyle: string
}

type FavouriteBody = {
  favourite: boolean
}

type PinBody = {
  pinned: boolean
}

type TrashBody = {
  trashToken: string
}

type DeleteBody = {
  version: number
}

const isValidNoteBody = (body: unknown): body is NoteBody => {
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body)
  ) {
    return false
  }

  const note = body as Record<string, unknown>

  return (
    typeof note.title === 'string' &&
    note.title.trim().length > 0 &&
    Array.from(note.title).length <= 255 &&
    typeof note.content === 'string' &&
    typeof note.tag === 'string' &&
    Array.from(note.tag).length <= 100 &&
    typeof note.color === 'string' &&
    Array.from(note.color).length <= 50 &&
    typeof note.paperStyle === 'string' &&
    Array.from(note.paperStyle).length <= 50
  )
}

const getPageNumber = (value: unknown): number => {
  const page = Number(value ?? 1)
  const offset = (page - 1) * 20

  return (
    Number.isSafeInteger(page) &&
    page > 0 &&
    Number.isSafeInteger(offset)
  )
    ? page
    : 1
}

const getNoteId = (value: string): number | null => {
  const id = Number(value)

  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export const createNote = async (
  req: Request<{}, unknown, NoteBody>,
  res: Response,
) => {
  if (!isValidNoteBody(req.body)) {
    return res.status(400).json({
      message: 'Invalid note data. All required fields must be provided.',
    })
  }

  try {
    const noteId = await noteService.createNote(req.userId!, req.body)

    return res.status(201).json({
      message: 'Note created successfully',
      noteId,
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to create note',
    })
  }
}

export const getNotes = async (req: Request, res: Response) => {
  try {
    const page = getPageNumber(req.query.page)
    const notes = await noteService.getNotes(req.userId!, page)

    return res.status(200).json(notes)
  } catch {
    return res.status(500).json({
      message: 'Failed to get notes',
    })
  }
}

export const getTrashNotes = async (req: Request, res: Response) => {
  try {
    const page = getPageNumber(req.query.page)
    const notes = await noteService.getTrashNotes(req.userId!, page)

    return res.status(200).json(notes)
  } catch {
    return res.status(500).json({
      message: 'Failed to get trash notes',
    })
  }
}

export const updateNote = async (
  req: Request<{ id: string }, unknown, NoteBody>,
  res: Response,
) => {
  const noteId = getNoteId(req.params.id)

  if (!noteId) {
    return res.status(400).json({ message: 'Invalid note ID' })
  }

  if (!isValidNoteBody(req.body)) {
    return res.status(400).json({
      message: 'Invalid note data. All required fields must be provided.',
    })
  }

  try {
    const affectedRows = await noteService.updateNote(
      req.userId!,
      noteId,
      req.body,
    )

    if (!affectedRows) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json({
      message: 'Note updated successfully',
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to update note',
    })
  }
}

export const toggleFavourite = async (
  req: Request<{ id: string }, unknown, FavouriteBody>,
  res: Response,
) => {
  const noteId = getNoteId(req.params.id)

  if (!noteId) {
    return res.status(400).json({ message: 'Invalid note ID' })
  }

  if (typeof req.body?.favourite !== 'boolean') {
    return res.status(400).json({
      message: 'Favourite must be a boolean',
    })
  }

  try {
    const affectedRows = await noteService.toggleFavourite(
      req.userId!,
      noteId,
      req.body.favourite,
    )

    if (!affectedRows) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json({
      message: 'Favourite updated successfully',
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to update favourite',
    })
  }
}

export const togglePin = async (
  req: Request<{ id: string }, unknown, PinBody>,
  res: Response,
) => {
  const noteId = getNoteId(req.params.id)

  if (!noteId) {
    return res.status(400).json({ message: 'Invalid note ID' })
  }

  if (typeof req.body?.pinned !== 'boolean') {
    return res.status(400).json({
      message: 'Pinned must be a boolean',
    })
  }

  try {
    const affectedRows = await noteService.togglePin(
      req.userId!,
      noteId,
      req.body.pinned,
    )

    if (!affectedRows) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json({
      message: 'Pin updated successfully',
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to update pin',
    })
  }
}

export const deleteNote = async (
  req: Request<{ id: string }, unknown, DeleteBody>,
  res: Response,
) => {
  const noteId = getNoteId(req.params.id)

  if (!noteId) {
    return res.status(400).json({ message: 'Invalid note ID' })
  }

  const { version } = req.body ?? {}

  if (!Number.isSafeInteger(version) || version < 1) {
    return res.status(400).json({
      message: 'A valid note version is required',
    })
  }

  try {
    const result = await noteService.deleteNote(
      req.userId!,
      noteId,
      version,
    )

    if (!result.affectedRows || !result.trashToken) {
      return res.status(409).json({
        message: 'Note has changed. Please refresh and try again.',
      })
    }

    return res.status(200).json({
      message: 'Note moved to trash',
      trashToken: result.trashToken,
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to delete note',
    })
  }
}

export const restoreNote = async (
  req: Request<{ id: string }, unknown, TrashBody>,
  res: Response,
) => {
  const noteId = getNoteId(req.params.id)

  if (!noteId) {
    return res.status(400).json({ message: 'Invalid note ID' })
  }

  const { trashToken } = req.body ?? {}

  if (typeof trashToken !== 'string' || !trashToken.trim()) {
    return res.status(400).json({
      message: 'A valid trash token is required',
    })
  }

  try {
    const affectedRows = await noteService.restoreNote(
      req.userId!,
      noteId,
      trashToken,
    )

    if (!affectedRows) {
      return res.status(404).json({
        message: 'Note not found or Trash entry has changed',
      })
    }

    return res.status(200).json({
      message: 'Note restored successfully',
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to restore note',
    })
  }
}

export const permanentlyDeleteNote = async (
  req: Request<{ id: string }, unknown, TrashBody>,
  res: Response,
) => {
  const noteId = getNoteId(req.params.id)

  if (!noteId) {
    return res.status(400).json({ message: 'Invalid note ID' })
  }

  const { trashToken } = req.body ?? {}

  if (typeof trashToken !== 'string' || !trashToken.trim()) {
    return res.status(400).json({
      message: 'A valid trash token is required',
    })
  }

  try {
    const affectedRows = await noteService.permanentlyDeleteNote(
      req.userId!,
      noteId,
      trashToken,
    )

    if (!affectedRows) {
      return res.status(404).json({
        message: 'Note not found or Trash entry has changed',
      })
    }

    return res.status(200).json({
      message: 'Note permanently deleted',
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to permanently delete note',
    })
  }
}
