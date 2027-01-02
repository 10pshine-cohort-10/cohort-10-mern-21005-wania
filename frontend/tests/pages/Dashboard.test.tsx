import { beforeEach, describe, expect, jest, test } from '@jest/globals'
import '@testing-library/jest-dom/jest-globals'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import Dashboard from '../../src/pages/Dashboard'

import {
  getCurrentUser,
  logoutUser,
} from '../../src/services/authService'

import {
  getNotes,
  getTrashNotes,
  toggleFavourite,
  togglePin,
  deleteNote,
  restoreNote,
  permanentlyDeleteNote,
} from '../../src/services/noteService'

import type { Note } from '../../src/services/noteService'

jest.mock('../../src/services/authService', () => ({
  getCurrentUser: jest.fn(),
  logoutUser: jest.fn(),
}))

jest.mock('../../src/services/noteService', () => ({
  getNotes: jest.fn(),
  getTrashNotes: jest.fn(),
  toggleFavourite: jest.fn(),
  togglePin: jest.fn(),
  deleteNote: jest.fn(),
  restoreNote: jest.fn(),
  permanentlyDeleteNote: jest.fn(),
}))

const testNote = {
  id: 1,
  title: 'My study notes',
  content: '<p>Important study content</p>',
  tag: 'Study',
  color: 'blue',
  paperStyle: 'Plain',
  updatedAt: '2026-12-29T10:00:00',
  favourite: false,
  pinned: false,
  deleted: false,
  trashToken: null,
  version: 1,
} as Note

const trashedNote = {
  ...testNote,
  id: 2,
  title: 'Deleted note',
  deleted: true,
  trashToken: 'test-trash-token',
} as Note

describe('Dashboard Page', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    sessionStorage.clear()

    jest.mocked(getCurrentUser).mockResolvedValue({
      id: 1,
      name: 'Test User',
      email: 'test@example.com',
    })

    jest.mocked(getNotes).mockResolvedValue([testNote])
    jest.mocked(getTrashNotes).mockResolvedValue([])

    jest.mocked(logoutUser).mockResolvedValue(undefined)

    jest.mocked(toggleFavourite).mockResolvedValue({
      message: 'Favourite updated successfully.',
    })

    jest.mocked(togglePin).mockResolvedValue({
      message: 'Pin updated successfully.',
    })

    jest.mocked(deleteNote).mockResolvedValue({
      message: 'Note moved to trash.',
      trashToken: 'new-trash-token',
    })

    jest.mocked(restoreNote).mockResolvedValue({
      message: 'Note restored successfully.',
    })

    jest.mocked(permanentlyDeleteNote).mockResolvedValue({
      message: 'Note permanently deleted.',
    })
  })

  const renderDashboard = () =>
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/login" element={<div>Login page</div>} />
          <Route
            path="/create-note"
            element={<div>Create Note page</div>}
          />
        </Routes>
      </MemoryRouter>,
    )

  test('should display the loading message', () => {
    jest.mocked(getCurrentUser).mockReturnValue(
      new Promise(() => {}),
    )

    renderDashboard()

    expect(
      screen.getByText('Loading your dashboard...'),
    ).toBeInTheDocument()
  })

  test('should display the dashboard and user information', async () => {
    renderDashboard()

    expect(
      await screen.findByText('Welcome, Test User!'),
    ).toBeInTheDocument()

    expect(screen.getByText('My Notes')).toBeInTheDocument()
    expect(screen.getByText('My study notes')).toBeInTheDocument()

    expect(
      screen.queryByText('test@example.com'),
    ).not.toBeInTheDocument()
  })

  test('should load notes and trash when the dashboard opens', async () => {
    renderDashboard()

    await waitFor(() => {
      expect(getNotes).toHaveBeenCalledWith(1)
      expect(getTrashNotes).toHaveBeenCalledWith(1)
    })
  })

  test('should navigate to All Notes', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'All Notes' }),
    )

    expect(
      screen.getByRole('heading', { name: 'All Notes' }),
    ).toBeInTheDocument()

    expect(screen.getByText('My study notes')).toBeInTheDocument()
  })

  test('should open the profile page', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Open profile menu' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'View Profile' }),
    )

    expect(screen.getByText('Your Profile')).toBeInTheDocument()

    expect(
      screen.getByRole('heading', { name: 'Test User' }),
    ).toBeInTheDocument()

    expect(screen.getByText('test@example.com')).toBeInTheDocument()
  })

  test('should change the dashboard theme', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Dark theme' }),
    )

    expect(document.querySelector('.dashboard')).toHaveClass('dark-theme')
    expect(sessionStorage.getItem('theme')).toBe('dark')
  })

  test('should toggle a note favourite', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Toggle favourite' }),
    )

    await waitFor(() => {
      expect(toggleFavourite).toHaveBeenCalledWith(1, true, 1)
    })
  })

  test('should toggle a note pin', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Pin or unpin note' }),
    )

    await waitFor(() => {
      expect(togglePin).toHaveBeenCalledWith(1, true, 1)
    })
  })

  test('should move a note to trash', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'More options' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete' }),
    )

    await waitFor(() => {
      expect(deleteNote).toHaveBeenCalledWith(1, 1)
    })

    await waitFor(() => {
      expect(screen.queryByText('My study notes')).not.toBeInTheDocument()
    })
  })

  test('should restore a deleted note', async () => {
    jest.mocked(getTrashNotes).mockResolvedValue([trashedNote])

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    expect(screen.getByText('Deleted note')).toBeInTheDocument()

    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options' })[0],
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Restore' }),
    )

    await waitFor(() => {
      expect(restoreNote).toHaveBeenCalledWith(
        2,
        'test-trash-token',
      )
    })
  })

  test('should permanently delete a note', async () => {
    jest.mocked(getTrashNotes).mockResolvedValue([trashedNote])

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options' })[0],
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete permanently' }),
    )

    await waitFor(() => {
      expect(permanentlyDeleteNote).toHaveBeenCalledWith(
        2,
        'test-trash-token',
      )
    })

    await waitFor(() => {
      expect(screen.queryByText('Deleted note')).not.toBeInTheDocument()
    })
  })

  test('should navigate to the create note page', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Create Note' }),
    )

    expect(screen.getByText('Create Note page')).toBeInTheDocument()
  })

  test('should log out and navigate to login', async () => {
    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Log Out' }),
    )

    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(logoutUser).toHaveBeenCalled()
    expect(sessionStorage.getItem('activeView')).toBeNull()
  })

  test('should display the empty dashboard guide when there are no notes', async () => {
    jest.mocked(getNotes).mockResolvedValue([])

    renderDashboard()

    expect(
      await screen.findByText('Make your notes your own.'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('Write it down'),
    ).toBeInTheDocument()
  })

  test('should display an error when notes fail to load', async () => {
    jest.mocked(getNotes).mockRejectedValue(
      new Error('Unable to load notes'),
    )

    renderDashboard()

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Unable to load notes',
      )
    })
  })

  test('should redirect to login when the session expires', async () => {
    jest.mocked(getCurrentUser).mockRejectedValue(
      new Error('Session expired'),
    )

    renderDashboard()

    expect(
      await screen.findByText('Login page'),
    ).toBeInTheDocument()
  })

  test('should display fallback errors when notes and trash fail with non-Error values', async () => {
    jest.mocked(getNotes).mockRejectedValue('Notes request failed')
    jest.mocked(getTrashNotes).mockRejectedValue('Trash request failed')

    renderDashboard()

    expect(
      await screen.findByText('Unable to load notes.'),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    expect(
      await screen.findByText('Unable to load trash.'),
    ).toBeInTheDocument()
  })

  test('should load more notes when Load More is clicked', async () => {
    const firstPage: Note[] = []

    for (let i = 1; i <= 20; i++) {
      firstPage.push({
        ...testNote,
        id: i,
        title: `Note ${i}`,
      })
    }

    const secondPage = {
      ...testNote,
      id: 21,
      title: 'Note 21',
    }

    jest.mocked(getNotes)
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce([secondPage])

    renderDashboard()

    await screen.findByText('Note 1')

    fireEvent.click(
      screen.getByRole('button', { name: 'All Notes' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Load More' }),
    )

    expect(await screen.findByText('Note 21')).toBeInTheDocument()
    expect(getNotes).toHaveBeenCalledWith(2)
  })

  test('should retry loading notes after a failure', async () => {
    jest.mocked(getNotes)
      .mockRejectedValueOnce(new Error('Unable to load notes'))
      .mockResolvedValueOnce([testNote])

    renderDashboard()

    expect(
      await screen.findByText('Unable to load notes'),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry' }),
    )

    expect(
      await screen.findByText('My study notes'),
    ).toBeInTheDocument()

    expect(getNotes).toHaveBeenCalledWith(1)
  })

  test('should retry loading trash after a failure', async () => {
    jest.mocked(getTrashNotes)
      .mockRejectedValueOnce(new Error('Unable to load trash'))
      .mockResolvedValueOnce([trashedNote])

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    expect(
      await screen.findByText('Unable to load trash'),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry' }),
    )

    expect(
      await screen.findByText('Deleted note'),
    ).toBeInTheDocument()

    expect(getTrashNotes).toHaveBeenCalledWith(1)
  })

  test('should display an error when loading more notes fails', async () => {
    const firstPage: Note[] = []

    for (let i = 1; i <= 20; i++) {
      firstPage.push({
        ...testNote,
        id: i,
        title: `Note ${i}`,
      })
    }

    jest.mocked(getNotes)
      .mockResolvedValueOnce(firstPage)
      .mockRejectedValueOnce(new Error('Unable to load more notes'))

    renderDashboard()

    await screen.findByText('Note 1')

    fireEvent.click(
      screen.getByRole('button', { name: 'All Notes' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Load More' }),
    )

    expect(
      await screen.findByText('Unable to load more notes'),
    ).toBeInTheDocument()
  })

  test('should display an error when loading more trash fails', async () => {
    const firstPage: Note[] = []

    for (let i = 1; i <= 20; i++) {
      firstPage.push({
        ...trashedNote,
        id: i,
        title: `Deleted note ${i}`,
      })
    }

    jest.mocked(getTrashNotes)
      .mockResolvedValueOnce(firstPage)
      .mockRejectedValueOnce(new Error('Unable to load more trash'))

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    await screen.findByText('Deleted note 1')

    fireEvent.click(
      screen.getByRole('button', { name: 'Load More' }),
    )

    expect(
      await screen.findByText('Unable to load more trash'),
    ).toBeInTheDocument()
  })

  test('should display an error when favourite update fails', async () => {
    jest.mocked(toggleFavourite).mockRejectedValue(
      new Error('Unable to update favourite'),
    )

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Toggle favourite' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Unable to update favourite')
  })

  test('should display an error when pin update fails', async () => {
    jest.mocked(togglePin).mockRejectedValue(
      new Error('Unable to update pin'),
    )

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Pin or unpin note' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Unable to update pin')
  })

  test('should display an error when deleting a note fails', async () => {
    jest.mocked(deleteNote).mockRejectedValue(
      new Error('Unable to delete note'),
    )

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'More options' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Unable to delete note')
  })

  test('should display an error when restoring a note fails', async () => {
    jest.mocked(getTrashNotes).mockResolvedValue([trashedNote])

    jest.mocked(restoreNote).mockRejectedValue(
      new Error('Unable to restore note'),
    )

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options' })[0],
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Restore' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Unable to restore note')
  })

  test('should display an error when permanent deletion fails', async () => {
    jest.mocked(getTrashNotes).mockResolvedValue([trashedNote])

    jest.mocked(permanentlyDeleteNote).mockRejectedValue(
      new Error('Unable to permanently delete note'),
    )

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options' })[0],
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete permanently' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Unable to permanently delete note')
  })

  test('should display an error when a deleted note has no trash token', async () => {
    const noteWithoutToken = {
      ...trashedNote,
      trashToken: null,
    }

    jest.mocked(getTrashNotes).mockResolvedValue([noteWithoutToken])

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options' })[0],
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Restore' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Trash token is missing')

    expect(restoreNote).not.toHaveBeenCalled()
  })

  test('should display an error when permanent deletion has no trash token', async () => {
    const noteWithoutToken = {
      ...trashedNote,
      trashToken: null,
    }

    jest.mocked(getTrashNotes).mockResolvedValue([noteWithoutToken])

    renderDashboard()

    await screen.findByText('My study notes')

    fireEvent.click(
      screen.getByRole('button', { name: 'Trash' }),
    )

    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options' })[0],
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete permanently' }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Trash token is missing')

    expect(permanentlyDeleteNote).not.toHaveBeenCalled()
  })
})
