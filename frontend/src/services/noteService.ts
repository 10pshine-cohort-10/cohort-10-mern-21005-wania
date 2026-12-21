export type Note = {
  id: number
  title: string
  content: string
  tag: string
  color: string
  paperStyle: string
  updatedAt: string
  favourite: boolean
  pinned: boolean
  deleted: boolean
  trashToken: string | null
}

export type NoteData = {
  title: string
  content: string
  tag: string
  color: string
  paperStyle: string
}

type ApiNote = {
  id: number
  title: string
  content: string
  tag: string
  color: string
  paper_style: string
  favourite: boolean
  pinned: boolean
  deleted: boolean
  trash_token: string | null
  updated_at: string
}

type DeleteNoteResponse = {
  message: string
  trashToken: string
}

const getHeaders = (): Record<string, string> => {
  const token = sessionStorage.getItem('token')

  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

const handleResponse = async (response: Response) => {
  const data = await response.json().catch(() => ({}))

  if (response.status === 401) {
    sessionStorage.removeItem('token')
  }

  if (!response.ok) {
    throw new Error(data.message || 'Something went wrong')
  }

  return data
}

const mapNote = (note: ApiNote): Note => ({
  id: note.id,
  title: note.title,
  content: note.content,
  tag: note.tag,
  color: note.color,
  paperStyle: note.paper_style,
  updatedAt: note.updated_at,
  favourite: Boolean(note.favourite),
  pinned: Boolean(note.pinned),
  deleted: Boolean(note.deleted),
  trashToken: note.trash_token ?? null,
})

export const getNotes = async (): Promise<Note[]> => {
  const response = await fetch('/api/notes', {
    headers: getHeaders(),
  })

  const notes: ApiNote[] = await handleResponse(response)
  return notes.map(mapNote)
}

export const getTrashNotes = async (): Promise<Note[]> => {
  const response = await fetch('/api/notes/trash', {
    headers: getHeaders(),
  })

  const notes: ApiNote[] = await handleResponse(response)
  return notes.map(mapNote)
}

export const createNote = async (note: NoteData) => {
  const response = await fetch('/api/notes', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(note),
  })

  return handleResponse(response)
}

export const updateNote = async (
  noteId: number,
  note: NoteData,
) => {
  const response = await fetch(`/api/notes/${noteId}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(note),
  })

  return handleResponse(response)
}

export const toggleFavourite = async (
  noteId: number,
  favourite: boolean,
) => {
  const response = await fetch(`/api/notes/${noteId}/favourite`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ favourite }),
  })

  return handleResponse(response)
}

export const togglePin = async (
  noteId: number,
  pinned: boolean,
) => {
  const response = await fetch(`/api/notes/${noteId}/pin`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ pinned }),
  })

  return handleResponse(response)
}

export const deleteNote = async (
  noteId: number,
): Promise<DeleteNoteResponse> => {
  const response = await fetch(`/api/notes/${noteId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  })

  return handleResponse(response)
}

export const restoreNote = async (
  noteId: number,
  trashToken: string,
) => {
  const response = await fetch(`/api/notes/${noteId}/restore`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ trashToken }),
  })

  return handleResponse(response)
}

export const permanentlyDeleteNote = async (
  noteId: number,
  trashToken: string,
) => {
  const response = await fetch(`/api/notes/${noteId}/permanent`, {
    method: 'DELETE',
    headers: getHeaders(),
    body: JSON.stringify({ trashToken }),
  })

  return handleResponse(response)
}
