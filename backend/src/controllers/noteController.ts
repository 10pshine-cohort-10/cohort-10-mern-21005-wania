import { Request, Response } from 'express'
import * as noteService from '../services/noteService'
import logger from '../config/logger'

type NoteParams = {
  id: string
}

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

type MessageResponse = {
  message: string
}

type CreateNoteResponse = MessageResponse & {
  noteId: number
}

type DeleteNoteResponse = MessageResponse & {
  trashToken: string | null
}

const VERSION_ERROR = 'This note has been updated. Please refresh and try again.'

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
  Array.from(body.title.trim()).length <= 255 &&
  typeof body.content === 'string' &&
  typeof body.tag === 'string' &&
  Array.from(body.tag.trim()).length <= 100 &&
  typeof body.color === 'string' &&
  Array.from(body.color.trim()).length <= 50 &&
  typeof body.paperStyle === 'string' &&
  Array.from(body.paperStyle.trim()).length <= 50

const handleError = (res: Response, error: unknown) => {
  const errorCode = (error as { code?: string })?.code

  if (errorCode === 'POOL_ENQUEUELIMIT') {
    logger.error(error, 'Notes service connection limit reached')

    return res.status(503).json({
      message: 'Notes service is busy. Please try again shortly.',
    })
  }

  logger.error(error, 'Note operation failed')

  return res.status(500).json({
    message: 'Something went wrong. Please try again.',
  })
}

export const createNote = async (
  req: Request<{}, CreateNoteResponse | MessageResponse, NoteBody>,
  res: Response<CreateNoteResponse | MessageResponse>,
) => {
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

    logger.info({ userId: req.userId, noteId }, 'Note created successfully')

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
    const page =
      req.query.page === undefined ? 1 : Number(req.query.page)

    if (!Number.isSafeInteger(page) || page < 1) {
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
    const page =
      req.query.page === undefined ? 1 : Number(req.query.page)

    if (!Number.isSafeInteger(page) || page < 1) {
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

export const updateNote = async (
  req: Request<NoteParams, MessageResponse, UpdateNoteBody>,
  res: Response<MessageResponse>,
) => {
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
    } = req.body

    const result = await noteService.updateNote(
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

    if (result.affectedRows === 0) {
      if (!result.noteFound) {
        return res.status(404).json({
          message: 'Note not found.',
        })
      }

      return res.status(409).json({ message: VERSION_ERROR })
    }

    logger.info({ userId: req.userId, noteId }, 'Note updated successfully')

    return res.status(200).json({
      message: 'Note updated successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const toggleFavourite = async (
  req: Request<NoteParams, MessageResponse, FavouriteBody>,
  res: Response<MessageResponse>,
) => {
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

    const { favourite, version } = req.body

    const result = await noteService.toggleFavourite(
      req.userId!,
      noteId,
      favourite,
      version,
    )

    if (result.affectedRows === 0) {
      if (!result.noteFound) {
        return res.status(404).json({
          message: 'Note not found.',
        })
      }

      return res.status(409).json({ message: VERSION_ERROR })
    }

    logger.info(
      { userId: req.userId, noteId },
      favourite ? 'Note added to favourites' : 'Note removed from favourites',
    )

    return res.status(200).json({
      message: 'Favourite updated successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const togglePin = async (
  req: Request<NoteParams, MessageResponse, PinBody>,
  res: Response<MessageResponse>,
) => {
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

    const { pinned, version } = req.body

    const result = await noteService.togglePin(
      req.userId!,
      noteId,
      pinned,
      version,
    )

    if (result.affectedRows === 0) {
      if (!result.noteFound) {
        return res.status(404).json({
          message: 'Note not found.',
        })
      }

      return res.status(409).json({ message: VERSION_ERROR })
    }

    logger.info(
      { userId: req.userId, noteId },
      pinned ? 'Note pinned successfully' : 'Note unpinned successfully',
    )

    return res.status(200).json({
      message: 'Pin updated successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const deleteNote = async (
  req: Request<NoteParams, MessageResponse, DeleteBody>,
  res: Response<DeleteNoteResponse | MessageResponse>,
) => {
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

    const { version } = req.body

    const result = await noteService.deleteNote(
      req.userId!,
      noteId,
      version,
    )

    if (result.affectedRows === 0) {
      if (!result.noteFound) {
        return res.status(404).json({
          message: 'Note not found.',
        })
      }

      return res.status(409).json({ message: VERSION_ERROR })
    }

    logger.info({ userId: req.userId, noteId }, 'Note moved to trash')

    return res.status(200).json({
      message: 'Note moved to trash successfully.',
      trashToken: result.trashToken,
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const restoreNote = async (
  req: Request<NoteParams, MessageResponse, TrashBody>,
  res: Response<MessageResponse>,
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

    const { trashToken } = req.body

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

    logger.info({ userId: req.userId, noteId }, 'Note restored successfully')

    return res.status(200).json({
      message: 'Note restored successfully.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}

export const permanentlyDeleteNote = async (
  req: Request<NoteParams, MessageResponse, TrashBody>,
  res: Response<MessageResponse>,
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

    const { trashToken } = req.body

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

    logger.info(
      { userId: req.userId, noteId },
      'Note permanently deleted',
    )

    return res.status(200).json({
      message: 'Note permanently deleted.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}
