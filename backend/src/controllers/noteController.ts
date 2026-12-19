import { Request, Response } from 'express'
import * as noteService from '../services/noteService'

export const createNote = async (req: Request, res: Response) => {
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
    const notes = await noteService.getNotes(req.userId!)

    return res.status(200).json(notes)
  } catch {
    return res.status(500).json({
      message: 'Failed to get notes',
    })
  }
}

export const getTrashNotes = async (req: Request, res: Response) => {
  try {
    const notes = await noteService.getTrashNotes(req.userId!)

    return res.status(200).json(notes)
  } catch {
    return res.status(500).json({
      message: 'Failed to get trash notes',
    })
  }
}

export const updateNote = async (req: Request, res: Response) => {
  try {
    const affectedRows = await noteService.updateNote(
      req.userId!,
      Number(req.params.id),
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

export const toggleFavourite = async (req: Request, res: Response) => {
  try {
    const affectedRows = await noteService.toggleFavourite(
      req.userId!,
      Number(req.params.id),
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

export const togglePin = async (req: Request, res: Response) => {
  try {
    const affectedRows = await noteService.togglePin(
      req.userId!,
      Number(req.params.id),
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

export const deleteNote = async (req: Request, res: Response) => {
  try {
    const affectedRows = await noteService.deleteNote(
      req.userId!,
      Number(req.params.id),
    )

    if (!affectedRows) {
      return res.status(404).json({ message: 'Note not found' })
    }

    return res.status(200).json({
      message: 'Note moved to trash',
    })
  } catch {
    return res.status(500).json({
      message: 'Failed to delete note',
    })
  }
}

export const restoreNote = async (req: Request, res: Response) => {
  try {
    const affectedRows = await noteService.restoreNote(
      req.userId!,
      Number(req.params.id),
    )

    if (!affectedRows) {
      return res.status(404).json({ message: 'Note not found' })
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
  req: Request,
  res: Response,
) => {
  try {
    const affectedRows = await noteService.permanentlyDeleteNote(
      req.userId!,
      Number(req.params.id),
    )

    if (!affectedRows) {
      return res.status(404).json({ message: 'Note not found' })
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
