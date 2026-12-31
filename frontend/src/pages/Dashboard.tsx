import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DOMPurify from 'dompurify'
import {
  LayoutDashboard, Notebook, NotebookPen, Heart, Pin, Trash2, Sun, Moon, Plus, UserCircle,
  MoreHorizontal, CalendarDays, RotateCcw, Pencil, PencilLine, Tags, LogOut,
} from 'lucide-react'

import {
  getCurrentUser,
  logoutUser,
  type User,
} from '../services/authService'

import {
  getNotes,
  getTrashNotes,
  toggleFavourite as toggleFavouriteApi,
  togglePin as togglePinApi,
  deleteNote as deleteNoteApi,
  restoreNote as restoreNoteApi,
  permanentlyDeleteNote,
  type Note,
} from '../services/noteService'

type Theme = 'light' | 'dark'

const allowedViews = [
  'Dashboard',
  'All Notes',
  'Favourites',
  'Pinned Notes',
  'Trash',
  'View Profile',
]

const NOTES_PER_PAGE = 20

function getSafeNoteContent(content: string) {
  return DOMPurify.sanitize(content)
}

function getTagStyle(tag: string) {
  const styles: Record<
    string,
    { background: string; color: string; border: string }
  > = {
    Study: {
      background: '#EEF5FF',
      color: '#3972B8',
      border: '#B8D1F0',
    },
    Personal: {
      background: '#FFF1F4',
      color: '#C45C78',
      border: '#F0C4D0',
    },
    Work: {
      background: '#FFF6E9',
      color: '#B87928',
      border: '#EBD0A5',
    },
    Ideas: {
      background: '#F6F0FF',
      color: '#8058B5',
      border: '#D7C5F0',
    },
  }

  return styles[tag] || {
    background: '#EDF7F1',
    color: '#43866A',
    border: '#C5E2D1',
  }
}

function getPaperColor(color: string) {
  const colors: Record<string, string> = {
    blue: '#EFF6FF',
    pink: '#FFF1F2',
    yellow: '#FFFBEB',
    purple: '#F5F3FF',
    green: '#F0FDF4',
    white: '#FFFFFF',
  }

  const normalizedColor = color?.toLowerCase().trim()

  if (normalizedColor?.startsWith('#')) {
    return normalizedColor
  }

  return colors[normalizedColor] || '#FFFFFF'
}

function getPaperStyle(style?: string) {
  const normalizedStyle = style?.toLowerCase().trim()

  if (
    normalizedStyle === 'lined' ||
    normalizedStyle === 'dotted' ||
    normalizedStyle === 'grid'
  ) {
    return normalizedStyle
  }

  return 'plain'
}

function Dashboard() {
  const navigate = useNavigate()

  const [user, setUser] = useState<User | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')
  const [notesError, setNotesError] = useState('')
  const [trashError, setTrashError] = useState('')

  const [notesPage, setNotesPage] = useState(1)
  const [trashPage, setTrashPage] = useState(1)

  const [hasMoreNotes, setHasMoreNotes] = useState(false)
  const [hasMoreTrash, setHasMoreTrash] = useState(false)

  const [isLoadingMoreNotes, setIsLoadingMoreNotes] = useState(false)
  const [isLoadingMoreTrash, setIsLoadingMoreTrash] = useState(false)

  const [activeView, setActiveView] = useState(() => {
    const savedView = sessionStorage.getItem('activeView')

    return allowedViews.includes(savedView || '')
      ? savedView!
      : 'Dashboard'
  })

  const [openMenu, setOpenMenu] = useState<number | null>(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)

  const [theme, setTheme] = useState<Theme>(() => {
    return sessionStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
  })

  const userName = user?.name || 'User'
  const userEmail = user?.email || ''

  useEffect(() => {
    let isActive = true

    const loadDashboard = async () => {
      try {
        const currentUser = await getCurrentUser()

        if (!isActive) return

        setUser(currentUser)

        const [activeResult, trashResult] = await Promise.allSettled([
          getNotes(1),
          getTrashNotes(1),
        ])

        if (!isActive) return

        if (activeResult.status === 'fulfilled') {
          setNotes((current) => [
            ...current.filter((note) => note.deleted),
            ...activeResult.value,
          ])
          setHasMoreNotes(activeResult.value.length === NOTES_PER_PAGE)
        } else {
          setNotesError(
            activeResult.reason instanceof Error
              ? activeResult.reason.message
              : 'Unable to load notes.'
          )
        }

        if (trashResult.status === 'fulfilled') {
          setNotes((current) => [
            ...current.filter((note) => !note.deleted),
            ...trashResult.value,
          ])
          setHasMoreTrash(trashResult.value.length === NOTES_PER_PAGE)
        } else {
          setTrashError(
            trashResult.reason instanceof Error
              ? trashResult.reason.message
              : 'Unable to load trash.'
          )
        }
      } catch (error) {
        if (!isActive) return

        const message =
          error instanceof Error ? error.message : 'Unable to load dashboard'

        setDashboardError(message)

        if (
          message.toLowerCase().includes('log in') ||
          message.toLowerCase().includes('unauthorized') ||
          message.toLowerCase().includes('session expired')
        ) {
          navigate('/login', { replace: true })
        }
      } finally {
        if (isActive) {
          setIsLoading(false)
        }
      }
    }

    loadDashboard()

    return () => {
      isActive = false
    }
  }, [navigate])

  useEffect(() => {
    sessionStorage.setItem('activeView', activeView)
  }, [activeView])

  useEffect(() => {
    sessionStorage.setItem('theme', theme)
  }, [theme])

  const activeNotes = notes.filter((note) => !note.deleted)

  const sortedNotes = [...activeNotes].sort(
    (a, b) =>
      new Date(b.updatedAt).getTime() -
      new Date(a.updatedAt).getTime()
  )

  const recentNotes = sortedNotes.slice(0, 4)

  const displayedNotes =
    activeView === 'Dashboard'
      ? recentNotes
      : activeView === 'Favourites'
        ? sortedNotes.filter((note) => note.favourite)
        : activeView === 'Pinned Notes'
          ? sortedNotes.filter((note) => note.pinned)
          : activeView === 'Trash'
            ? notes.filter((note) => note.deleted)
            : sortedNotes

  const loadMoreNotes = async () => {
    if (isLoadingMoreNotes || !hasMoreNotes) return

    try {
      setIsLoadingMoreNotes(true)

      const nextPage = notesPage + 1
      const nextNotes = await getNotes(nextPage)

      setNotes((current) => {
        const existingIds = new Set(current.map((note) => note.id))

        return [
          ...current,
          ...nextNotes.filter((note) => !existingIds.has(note.id)),
        ]
      })

      setNotesPage(nextPage)
      setHasMoreNotes(nextNotes.length === NOTES_PER_PAGE)
      setNotesError('')
    } catch (error) {
      setNotesError(
        error instanceof Error ? error.message : 'Unable to load more notes.'
      )
    } finally {
      setIsLoadingMoreNotes(false)
    }
  }

  const loadMoreTrash = async () => {
    if (isLoadingMoreTrash || !hasMoreTrash) return

    try {
      setIsLoadingMoreTrash(true)

      const nextPage = trashPage + 1
      const nextNotes = await getTrashNotes(nextPage)

      setNotes((current) => {
        const existingIds = new Set(current.map((note) => note.id))

        return [
          ...current,
          ...nextNotes.filter((note) => !existingIds.has(note.id)),
        ]
      })

      setTrashPage(nextPage)
      setHasMoreTrash(nextNotes.length === NOTES_PER_PAGE)
      setTrashError('')
    } catch (error) {
      setTrashError(
        error instanceof Error ? error.message : 'Unable to load more trash.'
      )
    } finally {
      setIsLoadingMoreTrash(false)
    }
  }

  const retryNotes = async () => {
    if (isLoadingMoreNotes) return

    try {
      setIsLoadingMoreNotes(true)

      const nextPage = hasMoreNotes ? notesPage + 1 : 1
      const nextNotes = await getNotes(nextPage)

      setNotes((current) => {
        const existingIds = new Set(current.map((note) => note.id))

        return [
          ...current,
          ...nextNotes.filter((note) => !existingIds.has(note.id)),
        ]
      })

      setNotesPage(nextPage)
      setHasMoreNotes(nextNotes.length === NOTES_PER_PAGE)
      setNotesError('')
    } catch (error) {
      setNotesError(
        error instanceof Error ? error.message : 'Unable to load notes.'
      )
    } finally {
      setIsLoadingMoreNotes(false)
    }
  }

  const retryTrash = async () => {
    if (isLoadingMoreTrash) return

    try {
      setIsLoadingMoreTrash(true)

      const nextPage = hasMoreTrash ? trashPage + 1 : 1
      const nextNotes = await getTrashNotes(nextPage)

      setNotes((current) => {
        const existingIds = new Set(current.map((note) => note.id))

        return [
          ...current,
          ...nextNotes.filter((note) => !existingIds.has(note.id)),
        ]
      })

      setTrashPage(nextPage)
      setHasMoreTrash(nextNotes.length === NOTES_PER_PAGE)
      setTrashError('')
    } catch (error) {
      setTrashError(
        error instanceof Error ? error.message : 'Unable to load trash.'
      )
    } finally {
      setIsLoadingMoreTrash(false)
    }
  }

  const toggleFavourite = async (id: number) => {
    const note = notes.find((item) => item.id === id)

    if (!note) return

    try {
      await toggleFavouriteApi(id, !note.favourite, note.version)

      setNotes((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                favourite: !item.favourite,
                version: item.version + 1,
              }
            : item
        )
      )

      setDashboardError('')
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : 'Unable to update favourite'
      )
    }
  }

  const togglePin = async (id: number) => {
    const note = notes.find((item) => item.id === id)

    if (!note) return

    try {
      await togglePinApi(id, !note.pinned, note.version)

      setNotes((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                pinned: !item.pinned,
                version: item.version + 1,
              }
            : item
        )
      )

      setDashboardError('')
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : 'Unable to update pin'
      )
    }
  }

  const deleteNote = async (id: number) => {
    const note = notes.find((item) => item.id === id)

    if (!note) return

    try {
      const result = await deleteNoteApi(id, note.version)

      setNotes((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                deleted: true,
                favourite: false,
                pinned: false,
                trashToken: result.trashToken,
                version: item.version + 1,
              }
            : item
        )
      )

      setOpenMenu(null)
      setDashboardError('')
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : 'Unable to delete note'
      )
    }
  }

  const restoreNote = async (id: number) => {
    const note = notes.find((item) => item.id === id)

    if (!note?.trashToken) {
      setDashboardError(
        'Trash token is missing. Please move the note to trash again.'
      )
      return
    }

    try {
      await restoreNoteApi(id, note.trashToken)

      setNotes((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                deleted: false,
                trashToken: null,
                version: item.version + 1,
              }
            : item
        )
      )

      setOpenMenu(null)
      setDashboardError('')
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : 'Unable to restore note'
      )
    }
  }

  const permanentlyDelete = async (id: number) => {
    const note = notes.find((item) => item.id === id)

    if (!note?.trashToken) {
      setDashboardError(
        'Trash token is missing. Please move the note to trash again.'
      )
      return
    }

    try {
      await permanentlyDeleteNote(id, note.trashToken)

      setNotes((current) =>
        current.filter((item) => item.id !== id)
      )

      setOpenMenu(null)
      setDashboardError('')
    } catch (error) {
      setDashboardError(
        error instanceof Error
          ? error.message
          : 'Unable to permanently delete note'
      )
    }
  }

  const handleLogout = async () => {
    try {
      await logoutUser()
    } finally {
      sessionStorage.removeItem('activeView')
      setProfileMenuOpen(false)
      navigate('/login', { replace: true })
    }
  }

  const navigation = [
    { label: 'Dashboard', icon: LayoutDashboard },
    { label: 'All Notes', icon: Notebook },
    { label: 'Favourites', icon: Heart },
    { label: 'Pinned Notes', icon: Pin },
    { label: 'Trash', icon: Trash2 },
  ]

  const pageTitle =
    activeView === 'Dashboard' ? 'My Notes' : activeView

  if (isLoading) {
    return (
      <div className="dashboard">
        <p>Loading your dashboard...</p>
      </div>
    )
  }

  return (
    <div className={`dashboard ${theme === 'dark' ? 'dark-theme' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <NotebookPen size={21} />
          </div>

          <div className="brand-text">
            <h2 className="logo">Paperly</h2>
            <p>your personal notes</p>
          </div>
        </div>

        <p className="sidebar-heading">WORKSPACE</p>

        <nav className="sidebar-menu">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              className={activeView === label ? 'active' : ''}
              onClick={() => {
                setActiveView(label)
                setDashboardError('')
                setOpenMenu(null)
                setProfileMenuOpen(false)
              }}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        <div className="sidebar-divider" />

        <p className="sidebar-heading tags-heading">MY TAGS</p>

        <div className="tag-list">
          <span className="tag-item tag-study">
            <i className="tag-dot study-dot" />
            Study
          </span>

          <span className="tag-item tag-personal">
            <i className="tag-dot personal-dot" />
            Personal
          </span>

          <span className="tag-item tag-work">
            <i className="tag-dot work-dot" />
            Work
          </span>

          <span className="tag-item tag-ideas">
            <i className="tag-dot ideas-dot" />
            Ideas
          </span>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-divider" />

          <button
            className="sidebar-settings"
            type="button"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            Log Out
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="header-actions">
            <button
              className={`theme-button ${theme === 'light' ? 'selected' : ''}`}
              type="button"
              aria-label="Light theme"
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
            >
              <Sun size={19} />
            </button>

            <button
              className={`theme-button ${theme === 'dark' ? 'selected' : ''}`}
              type="button"
              aria-label="Dark theme"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
            >
              <Moon size={19} />
            </button>

            <div className="profile-menu-wrapper">
              <button
                className="profile-icon"
                type="button"
                aria-label="Open profile menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((open) => !open)}
              >
                <UserCircle size={27} />
              </button>

              {profileMenuOpen && (
                <div className="note-menu profile-dropdown">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('View Profile')
                      setDashboardError('')
                      setProfileMenuOpen(false)
                      setOpenMenu(null)
                    }}
                  >
                    <UserCircle size={15} />
                    View Profile
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {dashboardError && (
          <p className="error-message" role="alert">
            {dashboardError}
          </p>
        )}

        {activeView === 'View Profile' ? (
          <section className="profile-page">
            <div className="profile-page-heading">
              <h1>Your Profile</h1>
              <p>View your account information.</p>
            </div>

            <div className="profile-card">
              <div className="profile-card-header">
                <div className="profile-avatar">
                  {userName.charAt(0).toUpperCase()}
                </div>

                <div className="profile-header-details">
                  <h2>{userName}</h2>
                </div>
              </div>

              <div className="profile-card-divider" />

              <div className="profile-information">
                <h3>Account Information</h3>

                <div className="profile-info-item">
                  <span>Full Name</span>
                  <strong>{userName}</strong>
                </div>

                <div className="profile-info-item">
                  <span>Email Address</span>
                  <strong>{userEmail || 'Email not available'}</strong>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <>
            <div className="welcome-section">
              <div className="welcome-text">
                <h1>Welcome, {userName}!</h1>
                <h2>What's on your mind today?</h2>
                <p>Capture your thoughts and ideas.</p>
              </div>
            </div>

            <section className="notes-section">
              <div className="notes-heading">
                <div>
                  <h2>{pageTitle}</h2>

                  <p>
                    {activeView === 'Dashboard'
                      ? 'Your four most recently updated notes.'
                      : activeView === 'Trash'
                        ? 'Your deleted notes.'
                        : 'Your personal collection of notes.'}
                  </p>
                </div>

                {activeView !== 'Trash' && (
                  <button
                    className="create-note-button"
                    type="button"
                    onClick={() => navigate('/create-note')}
                  >
                    <Plus size={18} />
                    Create Note
                  </button>
                )}
              </div>

              {activeView !== 'Trash' && notesError && (
                <div className="error-message" role="alert">
                  <p>{notesError}</p>
                  <button
                    type="button"
                    onClick={retryNotes}
                    disabled={isLoadingMoreNotes}
                  >
                    {isLoadingMoreNotes ? 'Loading...' : 'Retry'}
                  </button>
                </div>
              )}

              {activeView === 'Trash' && trashError && (
                <div className="error-message" role="alert">
                  <p>{trashError}</p>
                  <button
                    type="button"
                    onClick={retryTrash}
                    disabled={isLoadingMoreTrash}
                  >
                    {isLoadingMoreTrash ? 'Loading...' : 'Retry'}
                  </button>
                </div>
              )}

              {displayedNotes.length === 0 ? (
                activeView === 'Dashboard' &&
                activeNotes.length === 0 &&
                !notesError ? (
                  <section className="empty-dashboard-guide">
                    <div className="guide-intro">
                      <span className="guide-label">GETTING STARTED</span>

                      <h3>Make your notes your own.</h3>

                      <p>
                        Capture your thoughts and keep everything organised
                        in one place.
                      </p>
                    </div>

                    <div className="guide-features">
                      <article className="guide-feature">
                        <div className="guide-icon guide-icon-blue">
                          <PencilLine size={21} />
                        </div>

                        <div>
                          <h4>Write it down</h4>
                          <p>
                            Create notes for your thoughts, plans and reminders.
                          </p>
                        </div>
                      </article>

                      <article className="guide-feature">
                        <div className="guide-icon guide-icon-pink">
                          <Tags size={21} />
                        </div>

                        <div>
                          <h4>Organise with tags</h4>
                          <p>
                            Add Study, Personal, Work or Ideas tags to your notes.
                          </p>
                        </div>
                      </article>

                      <article className="guide-feature">
                        <div className="guide-icon guide-icon-yellow">
                          <Pin size={21} />
                        </div>

                        <div>
                          <h4>Keep important notes close</h4>
                          <p>
                            Pin or favourite notes you want to find quickly.
                          </p>
                        </div>
                      </article>
                    </div>
                  </section>
                ) : (
                  <div className="empty-notes">
                    <h3>
                      {activeView === 'Trash'
                        ? 'Your trash is empty.'
                        : activeView === 'Favourites'
                          ? hasMoreNotes
                            ? 'No favourites found on the loaded pages.'
                            : 'No favourite notes yet.'
                          : activeView === 'Pinned Notes'
                            ? hasMoreNotes
                              ? 'No pinned notes found on the loaded pages.'
                              : 'No pinned notes yet.'
                            : 'No notes yet.'}
                    </h3>

                    <p>
                      {activeView === 'Trash'
                        ? 'Deleted notes will appear here.'
                        : activeView === 'Favourites'
                          ? 'Notes you mark as favourite will appear here.'
                          : activeView === 'Pinned Notes'
                            ? 'Notes you pin will appear here.'
                            : 'Create your first note and keep all your thoughts in one place.'}
                    </p>
                  </div>
                )
              ) : (
                <div className="notes-grid">
                  {displayedNotes.map((note) => {
                    const tagStyle = getTagStyle(note.tag)
                    const paperStyle = getPaperStyle(note.paperStyle)
                    const safeContent = getSafeNoteContent(note.content || '')

                    return (
                      <article
                        className={`note-card paper-style-${paperStyle}`}
                        key={note.id}
                        style={{
                          backgroundColor: getPaperColor(note.color),
                        }}
                      >
                        <div className="note-card-header">
                          <span
                            className="note-tag"
                            style={{
                              background: tagStyle.background,
                              color: tagStyle.color,
                              border: `1px solid ${tagStyle.border}`,
                            }}
                          >
                            {note.tag || 'No Tag'}
                          </span>

                          <div className="note-actions">
                            {!note.deleted && (
                              <>
                                <button
                                  type="button"
                                  aria-label="Toggle favourite"
                                  title="Favourite"
                                  onClick={() => toggleFavourite(note.id)}
                                  className={note.favourite ? 'favourite-active' : ''}
                                >
                                  <Heart
                                    size={17}
                                    fill={note.favourite ? '#E5485D' : 'none'}
                                  />
                                </button>

                                <button
                                  type="button"
                                  aria-label="Pin or unpin note"
                                  title="Pin note"
                                  onClick={() => togglePin(note.id)}
                                  className={note.pinned ? 'pin-active' : ''}
                                >
                                  <Pin
                                    size={17}
                                    fill={note.pinned ? '#E5485D' : 'none'}
                                  />
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              aria-label="More options"
                              title="More options"
                              onClick={() =>
                                setOpenMenu(
                                  openMenu === note.id ? null : note.id
                                )
                              }
                            >
                              <MoreHorizontal size={19} />
                            </button>

                            {openMenu === note.id && (
                              <div className="note-menu">
                                {note.deleted ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => restoreNote(note.id)}
                                    >
                                      <RotateCcw size={15} />
                                      Restore
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => permanentlyDelete(note.id)}
                                    >
                                      <Trash2 size={15} />
                                      Delete permanently
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenu(null)
                                        navigate('/create-note', {
                                          state: { note },
                                        })
                                      }}
                                    >
                                      <Pencil size={15} />
                                      Edit
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => deleteNote(note.id)}
                                    >
                                      <Trash2 size={15} />
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <h3>{note.title}</h3>

                        <div
                          className="note-content"
                          dangerouslySetInnerHTML={{
                            __html: safeContent,
                          }}
                        />

                        <div className="note-footer">
                          <span>
                            <CalendarDays size={13} />
                            {new Date(note.updatedAt).toLocaleDateString('en-PK', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}

              {(activeView === 'All Notes' ||
                activeView === 'Favourites' ||
                activeView === 'Pinned Notes') &&
                hasMoreNotes && (
                  <button
                    className="create-note-button"
                    type="button"
                    onClick={loadMoreNotes}
                    disabled={isLoadingMoreNotes}
                  >
                    {isLoadingMoreNotes ? 'Loading...' : 'Load More'}
                  </button>
                )}

              {activeView === 'Trash' && hasMoreTrash && (
                <button
                  className="create-note-button"
                  type="button"
                  onClick={loadMoreTrash}
                  disabled={isLoadingMoreTrash}
                >
                  {isLoadingMoreTrash ? 'Loading...' : 'Load More'}
                </button>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default Dashboard
