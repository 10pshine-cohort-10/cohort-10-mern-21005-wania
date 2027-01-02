import { beforeEach, describe, expect, jest, test } from '@jest/globals'
import '@testing-library/jest-dom/jest-globals'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { RefObject } from 'react'

import CreateNote from '../../src/pages/CreateNote'

import {
  createNote,
  updateNote,
  togglePin,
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

const mockedCreateNote = jest.mocked(createNote)
const mockedUpdateNote = jest.mocked(updateNote)
const mockedTogglePin = jest.mocked(togglePin)
const mockedGetCurrentUser = jest.mocked(getCurrentUser)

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

    mockedGetCurrentUser.mockResolvedValue({
      id: 1,
      name: 'Test User',
      email: 'test@example.com',
    })

    mockedCreateNote.mockResolvedValue({
      noteId: 2,
      message: 'Note created successfully',
    })

    mockedUpdateNote.mockResolvedValue({
      message: 'Note updated successfully',
    })

    mockedTogglePin.mockResolvedValue({
      message: 'Pin updated successfully',
    })
  })

  const renderPage = (note?: Note) =>
    render(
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

  const renderCreateNote = async (note?: Note) => {
    const result = renderPage(note)

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Add tag/i }),
      ).toBeEnabled()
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

    expect(mockedCreateNote).not.toHaveBeenCalled()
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

    expect(mockedCreateNote).not.toHaveBeenCalled()
  })

  test('should create a note with the entered details', async () => {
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
      expect(mockedCreateNote).toHaveBeenCalledWith({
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
    await renderCreateNote(existingNote)

    fireEvent.change(
      screen.getByPlaceholderText('Enter note title...'),
      {
        target: { value: 'Updated study notes' },
      },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    await waitFor(() => {
      expect(mockedUpdateNote).toHaveBeenCalledWith(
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
    mockedCreateNote.mockRejectedValueOnce(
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

  test('should load saved custom tags', async () => {
    localStorage.setItem(
      'paperly-custom-tags-1',
      JSON.stringify(['Travel', 'Study', 'travel']),
    )

    await renderCreateNote()

    expect(
      screen.getByRole('option', { name: 'Travel' }),
    ).toBeInTheDocument()

    expect(
      screen.getAllByRole('option', { name: 'Travel' }),
    ).toHaveLength(1)

    await waitFor(() => {
      expect(
        localStorage.getItem('paperly-custom-tags-1'),
      ).toBe(JSON.stringify(['Travel']))
    })
  })

  test('should add a new custom tag', async () => {
    await renderCreateNote()

    fireEvent.click(
      screen.getByRole('button', { name: /Add tag/i }),
    )

    fireEvent.change(screen.getByLabelText('TAG NAME'), {
      target: { value: 'Travel' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Save' }),
    )

    expect(screen.getByLabelText('Choose tag')).toHaveValue('Travel')

    await waitFor(() => {
      expect(
        localStorage.getItem('paperly-custom-tags-1'),
      ).toBe(JSON.stringify(['Travel']))
    })
  })

  test('should select an existing tag instead of adding a duplicate', async () => {
    await renderCreateNote()

    fireEvent.click(
      screen.getByRole('button', { name: /Add tag/i }),
    )

    fireEvent.change(screen.getByLabelText('TAG NAME'), {
      target: { value: 'study' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Save' }),
    )

    expect(screen.getByLabelText('Choose tag')).toHaveValue('Study')

    await waitFor(() => {
      expect(
        localStorage.getItem('paperly-custom-tags-1'),
      ).toBe('[]')
    })
  })

  test('should retry loading custom tags after a failure', async () => {
    mockedGetCurrentUser.mockRejectedValueOnce(
      new Error('Unable to load user'),
    )

    renderPage()

    expect(
      await screen.findByText(
        'Unable to load your custom tags. Please try again.',
      ),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry' }),
    )

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Add tag/i }),
      ).toBeEnabled()
    })

    expect(mockedGetCurrentUser).toHaveBeenCalledTimes(2)
  })

  test('should create a pinned note', async () => {
    await renderCreateNote()

    fireEvent.change(
      screen.getByPlaceholderText('Enter note title...'),
      {
        target: { value: 'Pinned study note' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Pin' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    await waitFor(() => {
      expect(mockedCreateNote).toHaveBeenCalled()

      expect(mockedTogglePin).toHaveBeenCalledWith(
        2,
        true,
        1,
      )
    })

    expect(
      await screen.findByText('Note saved successfully!'),
    ).toBeInTheDocument()
  })

  test('should show a message when pinning a new note fails', async () => {
    mockedTogglePin.mockRejectedValueOnce(
      new Error('Unable to update pin'),
    )

    await renderCreateNote()

    fireEvent.change(
      screen.getByPlaceholderText('Enter note title...'),
      {
        target: { value: 'Pinned study note' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Pin' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    expect(
      await screen.findByText(
        'Note saved, but pin status could not be updated. You can change it from the dashboard.',
      ),
    ).toBeInTheDocument()
  })

  test('should update the pin status of an existing note', async () => {
    await renderCreateNote(existingNote)

    fireEvent.click(
      screen.getByRole('button', { name: 'Pin' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save Note' }))

    await waitFor(() => {
      expect(mockedUpdateNote).toHaveBeenCalled()

      expect(mockedTogglePin).toHaveBeenCalledWith(
        1,
        true,
        2,
      )
    })
  })

  test('should navigate to the dashboard when Cancel is clicked', async () => {
    await renderCreateNote()

    fireEvent.click(
      screen.getByRole('button', { name: 'Cancel' }),
    )

    expect(screen.getByText('Dashboard page')).toBeInTheDocument()
  })

  test('should navigate to the dashboard when Close is clicked', async () => {
    await renderCreateNote()

    fireEvent.click(
      screen.getByRole('button', { name: 'Close' }),
    )

    expect(screen.getByText('Dashboard page')).toBeInTheDocument()
  })
})
