import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { RefObject } from 'react'

import CreateNote from '../../src/pages/CreateNote'
import {
  createNote,
  updateNote,
} from '../../src/services/noteService'
import { getCurrentUser } from '../../src/services/authService'
import type { Note } from '../../src/services/noteService'

jest.mock('../../src/services/noteService', () => ({
  createNote: jest.fn(),
  updateNote: jest.fn(),
  togglePin: jest.fn(),
}))

jest.mock('../../src/services/authService', () => ({
  getCurrentUser: jest.fn(),
}))

jest.mock('../../src/components/NoteEditor', () => ({
  __esModule: true,
  default: ({
    editorRef,
  }: {
    editorRef: RefObject<HTMLDivElement | null>
  }) => (
    <div
      ref={editorRef}
      data-testid="note-editor"
      contentEditable
    />
  ),
}))

const existingNote = {
  id: 1,
  title: 'Existing note',
  content: '<p>Existing content</p>',
  tag: 'Study',
  color: 'blue',
  paperStyle: 'Dotted',
  updatedAt: '2026-12-30',
  favourite: false,
  pinned: false,
  deleted: false,
  trashToken: null,
  version: 1,
} as Note

describe('CreateNote Page', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()

    jest.mocked(getCurrentUser).mockResolvedValue({
      id: 1,
      name: 'Test User',
      email: 'test@example.com',
    })
  })

  const renderCreateNote = async (note?: Note) => {
    const result = render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/create-note',
            state: note ? { note } : null,
          },
        ]}
      >
        <Routes>
          <Route path="/create-note" element={<CreateNote />} />
          <Route
            path="/dashboard"
            element={<div>Dashboard page</div>}
          />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(localStorage.getItem('paperly-custom-tags-1')).toBe('[]')
    })

    return result
  }

  test('should display the create note page', async () => {
    await renderCreateNote()

    expect(
      screen.getByText('Create New Note'),
    ).toBeInTheDocument()

    expect(
      screen.getByPlaceholderText('Enter note title...'),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Save Note' }),
    ).toBeInTheDocument()
  })

  test('should show an error when saving an empty note', async () => {
    await renderCreateNote()

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    expect(
      screen.getByText('Please enter something to save.'),
    ).toBeInTheDocument()

    expect(createNote).not.toHaveBeenCalled()
  })

  test('should require a title when note content is entered', async () => {
    await renderCreateNote()

    const editor = screen.getByTestId('note-editor')

    editor.innerHTML = '<p>Some note content</p>'

    Object.defineProperty(editor, 'innerText', {
      value: 'Some note content',
      configurable: true,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    expect(
      screen.getByText('Please enter a title.'),
    ).toBeInTheDocument()

    expect(createNote).not.toHaveBeenCalled()
  })

  test('should create a note with the entered details', async () => {
    jest.mocked(createNote).mockResolvedValue({
      noteId: 2,
      message: 'Note created successfully',
    })

    await renderCreateNote()

    fireEvent.change(
      screen.getByPlaceholderText('Enter note title...'),
      {
        target: { value: 'My study notes' },
      },
    )

    fireEvent.change(screen.getByLabelText('Choose tag'), {
      target: { value: 'Study' },
    })

    fireEvent.change(document.getElementById('paper-theme')!, {
      target: { value: 'Dotted' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Blue background' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    await waitFor(() => {
      expect(createNote).toHaveBeenCalledWith({
        title: 'My study notes',
        content: '',
        tag: 'Study',
        color: 'blue',
        paperStyle: 'Dotted',
      })
    })

    expect(
      await screen.findByText('Note saved successfully!'),
    ).toBeInTheDocument()
  })

  test('should display existing note details when editing', async () => {
    await renderCreateNote(existingNote)

    expect(screen.getByText('Edit Note')).toBeInTheDocument()

    expect(
      screen.getByPlaceholderText('Enter note title...'),
    ).toHaveValue('Existing note')

    expect(screen.getByLabelText('Choose tag')).toHaveValue('Study')
  })

  test('should update an existing note', async () => {
    jest.mocked(updateNote).mockResolvedValue({
      message: 'Note updated successfully',
    })

    await renderCreateNote(existingNote)

    fireEvent.change(
      screen.getByPlaceholderText('Enter note title...'),
      {
        target: { value: 'Updated study notes' },
      },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    await waitFor(() => {
      expect(updateNote).toHaveBeenCalledWith(
        1,
        {
          title: 'Updated study notes',
          content: '<p>Existing content</p>',
          tag: 'Study',
          color: 'blue',
          paperStyle: 'Dotted',
        },
        1,
      )
    })
  })

  test('should display an error when saving fails', async () => {
    jest.mocked(createNote).mockRejectedValue(
      new Error('Unable to save note'),
    )

    await renderCreateNote()

    fireEvent.change(
      screen.getByPlaceholderText('Enter note title...'),
      {
        target: { value: 'My new note' },
      },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    expect(
      await screen.findByText('Unable to save note'),
    ).toBeInTheDocument()
  })
})
