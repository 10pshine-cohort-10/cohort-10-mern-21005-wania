import { Request, Response } from 'express'
import * as noteService from '../services/noteService'

type NoteBody = {
  title: string
  content: string
  tag: string
  color: string
  paperStyle: string
}

type UpdateNoteBody = NoteBody & {
  version: number
}

type FavouriteBody = {
  favourite: boolean
  version: number
}

type PinBody = {
  pinned: boolean
  version: number
}

type TrashBody = {
  trashToken: string
}

type DeleteBody = {
  version: number
}

const VERSION_ERROR = 'This note has been updated. Please refresh and try again.'
const MAX_PAGE = 1000

const isValidVersion = (version: number) =>
  Number.isSafeInteger(version) && version > 0

const isValidNoteId = (noteId: number) =>
  Number.isInteger(noteId) && noteId > 0

const isValidTrashToken = (trashToken: string) =>
  typeof trashToken === 'string' && !!trashToken.trim()

const isValidNote = (body: NoteBody) =>
  body !== null &&
  typeof body === 'object' &&
  typeof body.title === 'string' &&
  !!body.title.trim() &&
  Array.from(body.title).length <= 255 &&
  typeof body.content === 'string' &&
  typeof body.tag === 'string' &&
  Array.from(body.tag).length <= 100 &&
  typeof body.color === 'string' &&
  Array.from(body.color).length <= 50 &&
  typeof body.paperStyle === 'string' &&
  Array.from(body.paperStyle).length <= 50

const handleError = (res: Response, error: unknown) => {
  const errorCode = (error as { code?: string })?.code

  if (errorCode === 'POOL_ENQUEUELIMIT') {
    return res.status(503).json({
      message: 'Notes service is busy. Please try again shortly.',
    })
  }

  return res.status(500).json({
    message: 'Something went wrong. Please try again.',
  })
}

export const createNote = async (req: Request, res: Response) => {
  try {
    if (!req.body || !isValidNote(req.body)) {
      return res.status(400).json({
        message: 'Please provide valid note details.',
      })
    }

    const { title, content, tag, color, paperStyle } = req.body

    const noteId = await noteService.createNote(req.userId!, {
      title: title.trim(),
      content,
      tag: tag.trim(),
      color: color.trim(),
      paperStyle: paperStyle.trim(),
    })

    return res.status(201).json({
      message: 'Note created successfully.',
      noteId,
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const getNotes = async (req: Request, res: Response) => {
  try {
    const page = Number(req.query.page) || 1

    if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
      return res.status(400).json({
        message: 'Invalid page number.',
      })
    }

    const notes = await noteService.getNotes(req.userId!, page)

    return res.status(200).json(notes)
  } catch (error) {
    return handleError(res, error)
  }
}

export const getTrashNotes = async (req: Request, res: Response) => {
  try {
    const page = Number(req.query.page) || 1

    if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
      return res.status(400).json({
        message: 'Invalid page number.',
      })
    }

    const notes = await noteService.getTrashNotes(req.userId!, page)

    return res.status(200).json(notes)
  } catch (error) {
    return handleError(res, error)
  }
}

export const updateNote = async (req: Request, res: Response) => {
  try {
    const noteId = Number(req.params.id)

    if (!isValidNoteId(noteId)) {
      return res.status(400).json({
        message: 'Invalid note ID.',
      })
    }

    if (
      !req.body ||
      !isValidNote(req.body) ||
      !isValidVersion(req.body.version)
    ) {
      return res.status(400).json({
        message: 'Please provide valid note details.',
      })
    }

    const {
      title,
      content,
      tag,
      color,
      paperStyle,
      version,
    } = req.body as UpdateNoteBody

    const affectedRows = await noteService.updateNote(
      req.userId!,
      noteId,
      {
        title: title.trim(),
        content,
        tag: tag.trim(),
        color: color.trim(),
        paperStyle: paperStyle.trim(),
      },
      version,
    )

    if (affectedRows === 0) {
      return res.status(409).json({ message: VERSION_ERROR })
    }

    return res.status(200).json({
      message: 'Note updated successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const toggleFavourite = async (req: Request, res: Response) => {
  try {
    const noteId = Number(req.params.id)

    if (!isValidNoteId(noteId)) {
      return res.status(400).json({
        message: 'Invalid note ID.',
      })
    }

    if (
      !req.body ||
      !isValidVersion(req.body.version) ||
      typeof req.body.favourite !== 'boolean'
    ) {
      return res.status(400).json({
        message: 'Please provide a valid favourite value and version.',
      })
    }

    const { favourite, version } = req.body as FavouriteBody

    const affectedRows = await noteService.toggleFavourite(
      req.userId!,
      noteId,
      favourite,
      version,
    )

    if (affectedRows === 0) {
      return res.status(409).json({ message: VERSION_ERROR })
    }

    return res.status(200).json({
      message: 'Favourite updated successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const togglePin = async (req: Request, res: Response) => {
  try {
    const noteId = Number(req.params.id)

    if (!isValidNoteId(noteId)) {
      return res.status(400).json({
        message: 'Invalid note ID.',
      })
    }

    if (
      !req.body ||
      !isValidVersion(req.body.version) ||
      typeof req.body.pinned !== 'boolean'
    ) {
      return res.status(400).json({
        message: 'Please provide a valid pin value and version.',
      })
    }

    const { pinned, version } = req.body as PinBody

    const affectedRows = await noteService.togglePin(
      req.userId!,
      noteId,
      pinned,
      version,
    )

    if (affectedRows === 0) {
      return res.status(409).json({ message: VERSION_ERROR })
    }

    return res.status(200).json({
      message: 'Pin updated successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const deleteNote = async (req: Request, res: Response) => {
  try {
    const noteId = Number(req.params.id)

    if (!isValidNoteId(noteId)) {
      return res.status(400).json({
        message: 'Invalid note ID.',
      })
    }

    if (!req.body || !isValidVersion(req.body.version)) {
      return res.status(400).json({
        message: 'Invalid note version.',
      })
    }

    const { version } = req.body as DeleteBody

    const result = await noteService.deleteNote(
      req.userId!,
      noteId,
      version,
    )

    if (result.affectedRows === 0) {
      return res.status(409).json({ message: VERSION_ERROR })
    }

    return res.status(200).json({
      message: 'Note moved to trash successfully.',
      trashToken: result.trashToken,
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const restoreNote = async (req: Request, res: Response) => {
  try {
    const noteId = Number(req.params.id)

    if (!isValidNoteId(noteId)) {
      return res.status(400).json({
        message: 'Invalid note ID.',
      })
    }

    if (!req.body || !isValidTrashToken(req.body.trashToken)) {
      return res.status(400).json({
        message: 'Invalid trash token.',
      })
    }

    const { trashToken } = req.body as TrashBody

    const affectedRows = await noteService.restoreNote(
      req.userId!,
      noteId,
      trashToken,
    )

    if (affectedRows === 0) {
      return res.status(404).json({
        message: 'Note not found in trash.',
      })
    }

    return res.status(200).json({
      message: 'Note restored successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const permanentlyDeleteNote = async (
  req: Request,
  res: Response,
) => {
  try {
    const noteId = Number(req.params.id)

    if (!isValidNoteId(noteId)) {
      return res.status(400).json({
        message: 'Invalid note ID.',
      })
    }

    if (!req.body || !isValidTrashToken(req.body.trashToken)) {
      return res.status(400).json({
        message: 'Invalid trash token.',
      })
    }

    const { trashToken } = req.body as TrashBody

    const affectedRows = await noteService.permanentlyDeleteNote(
      req.userId!,
      noteId,
      trashToken,
    )

    if (affectedRows === 0) {
      return res.status(404).json({
        message: 'Note not found in trash.',
      })
    }

    return res.status(200).json({
      message: 'Note permanently deleted.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}
