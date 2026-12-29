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
  version: number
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
  version: number
}

type MessageResponse = {
  message: string
}

type CreateNoteResponse = MessageResponse & {
  noteId: number
}

type DeleteNoteResponse = MessageResponse & {
  trashToken: string
}

const isApiNote = (data: unknown): data is ApiNote => {
  if (!data || typeof data !== 'object') {
    return false
  }

  const note = data as Record<string, unknown>

  return (
    typeof note.id === 'number' &&
    typeof note.title === 'string' &&
    typeof note.content === 'string' &&
    typeof note.tag === 'string' &&
    typeof note.color === 'string' &&
    typeof note.paper_style === 'string' &&
    typeof note.favourite === 'boolean' &&
    typeof note.pinned === 'boolean' &&
    typeof note.deleted === 'boolean' &&
    (typeof note.trash_token === 'string' || note.trash_token === null) &&
    typeof note.updated_at === 'string' &&
    typeof note.version === 'number'
  )
}

const isApiNoteArray = (data: unknown): data is ApiNote[] =>
  Array.isArray(data) && data.every(isApiNote)

const isMessageResponse = (data: unknown): data is MessageResponse =>
  !!data &&
  typeof data === 'object' &&
  typeof (data as Record<string, unknown>).message === 'string'

const isCreateNoteResponse = (
  data: unknown,
): data is CreateNoteResponse =>
  isMessageResponse(data) &&
  typeof (data as Record<string, unknown>).noteId === 'number'

const isDeleteNoteResponse = (data: unknown): data is DeleteNoteResponse =>
  isMessageResponse(data) &&
  typeof (data as Record<string, unknown>).trashToken === 'string'

const getHeaders = (): Record<string, string> => {
  const token = sessionStorage.getItem('token')

  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

const handleResponse = async <T>(
  response: Response,
  isValidResponse: (data: unknown) => data is T,
): Promise<T> => {
  const data: unknown = await response.json().catch(() => ({}))

  if (response.status === 401) {
    sessionStorage.removeItem('token')
    window.dispatchEvent(new Event('auth:unauthorized'))
  }

  if (!response.ok) {
    const responseMessage =
      data && typeof data === 'object'
        ? (data as Record<string, unknown>).message
        : null

    const message =
      typeof responseMessage === 'string' && responseMessage.trim()
        ? responseMessage
        : 'Something went wrong'

    throw new Error(message)
  }

  if (!isValidResponse(data)) {
    throw new Error('Invalid server response')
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
  version: note.version,
})

export const getNotes = async (page: number = 1): Promise<Note[]> => {
  const response = await fetch(`/api/notes?page=${page}`, {
    headers: getHeaders(),
  })

  const notes = await handleResponse(response, isApiNoteArray)
  return notes.map(mapNote)
}

export const getTrashNotes = async (page: number = 1): Promise<Note[]> => {
  const response = await fetch(`/api/notes/trash?page=${page}`, {
    headers: getHeaders(),
  })

  const notes = await handleResponse(response, isApiNoteArray)
  return notes.map(mapNote)
}

export const createNote = async (
  note: NoteData,
): Promise<CreateNoteResponse> => {
  const response = await fetch('/api/notes', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(note),
  })

  return handleResponse(response, isCreateNoteResponse)
}

export const updateNote = async (
  noteId: number,
  note: NoteData,
  version: number,
): Promise<MessageResponse> => {
  const response = await fetch(`/api/notes/${noteId}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify({ ...note, version }),
  })

  return handleResponse(response, isMessageResponse)
}

export const toggleFavourite = async (
  noteId: number,
  favourite: boolean,
  version: number,
): Promise<MessageResponse> => {
  const response = await fetch(`/api/notes/${noteId}/favourite`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ favourite, version }),
  })

  return handleResponse(response, isMessageResponse)
}

export const togglePin = async (
  noteId: number,
  pinned: boolean,
  version: number,
): Promise<MessageResponse> => {
  const response = await fetch(`/api/notes/${noteId}/pin`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ pinned, version }),
  })

  return handleResponse(response, isMessageResponse)
}

export const deleteNote = async (
  noteId: number,
  version: number,
): Promise<DeleteNoteResponse> => {
  const response = await fetch(`/api/notes/${noteId}`, {
    method: 'DELETE',
    headers: getHeaders(),
    body: JSON.stringify({ version }),
  })

  return handleResponse(response, isDeleteNoteResponse)
}

export const restoreNote = async (
  noteId: number,
  trashToken: string,
): Promise<MessageResponse> => {
  const response = await fetch(`/api/notes/${noteId}/restore`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ trashToken }),
  })

  return handleResponse(response, isMessageResponse)
}

export const permanentlyDeleteNote = async (
  noteId: number,
  trashToken: string,
): Promise<MessageResponse> => {
  const response = await fetch(`/api/notes/${noteId}/permanent`, {
    method: 'DELETE',
    headers: getHeaders(),
    body: JSON.stringify({ trashToken }),
  })

  return handleResponse(response, isMessageResponse)
}
