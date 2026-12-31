import {
  getNotes,
  getTrashNotes,
  createNote,
  updateNote,
  toggleFavourite,
  togglePin,
  deleteNote,
  restoreNote,
  permanentlyDeleteNote,
} from '../../src/services/noteService'

describe('Note Service', () => {
  let fetchMock: jest.Mock

  const noteData = {
    title: 'Test Note',
    content: 'This is a test note',
    tag: 'Study',
    color: 'blue',
    paperStyle: 'Plain',
  }

  const apiNote = {
    id: 1,
    title: 'Test Note',
    content: 'This is a test note',
    tag: 'Study',
    color: 'blue',
    paper_style: 'Plain',
    favourite: false,
    pinned: false,
    deleted: false,
    trash_token: null,
    updated_at: '2026-12-30T10:00:00.000Z',
    version: 1,
  }

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock = jest.fn()
    global.fetch = fetchMock
  })

  test('should fetch notes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [apiNote],
    })

    const notes = await getNotes()

    expect(notes).toHaveLength(1)
    expect(notes[0].title).toBe('Test Note')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes?page=1',
      expect.any(Object),
    )
  })

  test('should fetch notes from the selected page', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    })

    await getNotes(2)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes?page=2',
      expect.any(Object),
    )
  })

  test('should map API note fields correctly', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [apiNote],
    })

    const notes = await getNotes()

    expect(notes[0]).toEqual({
      id: 1,
      title: 'Test Note',
      content: 'This is a test note',
      tag: 'Study',
      color: 'blue',
      paperStyle: 'Plain',
      updatedAt: '2026-12-30T10:00:00.000Z',
      favourite: false,
      pinned: false,
      deleted: false,
      trashToken: null,
      version: 1,
    })
  })

  test('should fetch trash notes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [apiNote],
    })

    const notes = await getTrashNotes()

    expect(notes).toHaveLength(1)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/trash?page=1',
      expect.any(Object),
    )
  })

  test('should create a note', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        message: 'Note created successfully',
        noteId: 1,
      }),
    })

    const result = await createNote(noteData)

    expect(result.noteId).toBe(1)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(noteData),
      }),
    )
  })

  test('should update a note', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Note updated successfully',
      }),
    })

    await updateNote(1, noteData, 2)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/1',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          ...noteData,
          version: 2,
        }),
      }),
    )
  })

  test('should toggle favourite status', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Favourite updated successfully',
      }),
    })

    await toggleFavourite(1, true, 2)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/1/favourite',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          favourite: true,
          version: 2,
        }),
      }),
    )
  })

  test('should toggle pin status', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Pin updated successfully',
      }),
    })

    await togglePin(1, true, 2)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/1/pin',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          pinned: true,
          version: 2,
        }),
      }),
    )
  })

  test('should move a note to trash', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Note moved to trash',
        trashToken: 'test-trash-token',
      }),
    })

    const result = await deleteNote(1, 2)

    expect(result.trashToken).toBe('test-trash-token')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/1',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({
          version: 2,
        }),
      }),
    )
  })

  test('should restore a note', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Note restored successfully',
      }),
    })

    await restoreNote(1, 'test-trash-token')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/1/restore',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          trashToken: 'test-trash-token',
        }),
      }),
    )
  })

  test('should permanently delete a note', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Note permanently deleted',
      }),
    })

    await permanentlyDeleteNote(1, 'test-trash-token')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes/1/permanent',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({
          trashToken: 'test-trash-token',
        }),
      }),
    )
  })

  test('should send authorization token with request', async () => {
    sessionStorage.setItem('token', 'test-token')

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    })

    await getNotes()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/notes?page=1',
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-token',
        },
      },
    )
  })

  test('should show an error for invalid server response', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Invalid response',
      }),
    })

    await expect(getNotes()).rejects.toThrow(
      'Invalid server response',
    )
  })

  test('should show server error message', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        message: 'Note not found',
      }),
    })

    await expect(getNotes()).rejects.toThrow('Note not found')
  })

  test('should use default error message when server message is empty', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({
        message: '   ',
      }),
    })

    await expect(getNotes()).rejects.toThrow(
      'Something went wrong',
    )
  })

  test('should remove token and dispatch unauthorized event on 401', async () => {
    sessionStorage.setItem('token', 'invalid-token')

    const unauthorizedHandler = jest.fn()

    window.addEventListener(
      'auth:unauthorized',
      unauthorizedHandler,
    )

    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        message: 'Unauthorized',
      }),
    })

    await expect(getNotes()).rejects.toThrow('Unauthorized')

    expect(sessionStorage.getItem('token')).toBeNull()
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1)

    window.removeEventListener(
      'auth:unauthorized',
      unauthorizedHandler,
    )
  })
})
