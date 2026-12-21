
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Notebook,
  NotebookPen,
  Heart,
  Pin,
  Trash2,
  Settings,
  Sun,
  Moon,
  Plus,
  UserCircle,
  MoreHorizontal,
  CalendarDays,
  RotateCcw,
  Pencil,
  UserRound,
  CheckCircle,
} from 'lucide-react'

import {
  getCurrentUser,
  logoutUser,
  changePassword,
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

function getSafeNoteContent(content: string) {
  const container = document.createElement('div')
  container.innerHTML = content

  container.querySelectorAll(
    'script, style, iframe, object, embed, form'
  ).forEach((element) => element.remove())

  container.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      if (
        attribute.name.toLowerCase().startsWith('on') ||
        (
          ['href', 'src'].includes(attribute.name.toLowerCase()) &&
          /^\s*javascript:/i.test(attribute.value)
        )
      ) {
        element.removeAttribute(attribute.name)
      }
    })
  })

  return container.innerHTML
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

function getPasswordByteLength(password: string) {
  return new TextEncoder().encode(password).length
}

function Dashboard() {
  const navigate = useNavigate()

  const [user, setUser] = useState<User | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')

  const [activeView, setActiveView] = useState(() => {
    const savedView = sessionStorage.getItem('activeView')

    return allowedViews.includes(savedView || '')
      ? savedView!
      : 'Dashboard'
  })

  const [openMenu, setOpenMenu] = useState<number | null>(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [isChangingPassword, setIsChangingPassword] = useState(false)

  const [theme, setTheme] = useState<Theme>(() => {
    return sessionStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
  })

  const userName = user?.name || 'User'
  const userEmail = user?.email || ''

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const currentUser = await getCurrentUser()
        setUser(currentUser)

        const [activeNotes, trashNotes] = await Promise.all([
          getNotes(),
          getTrashNotes(),
        ])

        setNotes([...activeNotes, ...trashNotes])
      } catch (error) {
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
        setIsLoading(false)
      }
    }

    loadDashboard()
  }, [navigate])

  useEffect(() => {
    sessionStorage.setItem('activeView', activeView)
  }, [activeView])

  useEffect(() => {
    sessionStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    if (!passwordSuccess) return

    const timer = setTimeout(() => {
      setPasswordSuccess('')
    }, 500)

    return () => clearTimeout(timer)
  }, [passwordSuccess])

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

  const toggleFavourite = async (id: number) => {
    const note = notes.find((item) => item.id === id)

    if (!note) return

    try {
      await toggleFavouriteApi(id, !note.favourite)

      setNotes((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, favourite: !item.favourite }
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
      await togglePinApi(id, !note.pinned)

      setNotes((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, pinned: !item.pinned }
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
    try {
      const result = await deleteNoteApi(id)

      setNotes((current) =>
        current.map((note) =>
          note.id === id
            ? {
                ...note,
                deleted: true,
                favourite: false,
                pinned: false,
                trashToken: result.trashToken,
              }
            : note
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
            ? { ...item, deleted: false, trashToken: null }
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

  const resetPasswordForm = () => {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setPasswordError('')
  }

  const handlePasswordValidation = async () => {
    setPasswordError('')
    setPasswordSuccess('')

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Please fill in all fields.')
      return
    }

    if (getPasswordByteLength(newPassword) > 72) {
      setPasswordError('Password is too long. Please use a shorter password.')
      return
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.')
      return
    }

    try {
      setIsChangingPassword(true)

      const result = await changePassword({
        currentPassword,
        newPassword,
      })

      resetPasswordForm()
      setShowPasswordForm(false)
      setPasswordSuccess(
        result.message || 'Password changed successfully!'
      )
    } catch (error) {
      setPasswordError(
        error instanceof Error
          ? error.message
          : 'Unable to change password. Please try again.'
      )
    } finally {
      setIsChangingPassword(false)
    }
  }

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
                setSettingsMenuOpen(false)
                setShowPasswordForm(false)
                setPasswordSuccess('')
                resetPasswordForm()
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
            className={`sidebar-settings ${
              settingsMenuOpen || activeView === 'View Profile'
                ? 'active'
                : ''
            }`}
            type="button"
            aria-expanded={settingsMenuOpen}
            onClick={() => {
              setSettingsMenuOpen((open) => !open)
              setProfileMenuOpen(false)
            }}
          >
            <Settings size={18} />
            Settings
          </button>

          {settingsMenuOpen && (
            <div className="settings-dropdown">
              <button
                type="button"
                onClick={() => {
                  setActiveView('View Profile')
                  setDashboardError('')
                  setSettingsMenuOpen(false)
                  setOpenMenu(null)
                  setShowPasswordForm(false)
                  setPasswordSuccess('')
                  resetPasswordForm()
                }}
              >
                <UserRound size={17} />
                View Profile
              </button>
            </div>
          )}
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
                  <button type="button" onClick={handleLogout}>
                    <UserCircle size={15} />
                    Log Out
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
              <h1>My Profile</h1>
              <p>View and manage your account information.</p>
            </div>

            <div className="profile-card">
              <div className="profile-card-header">
                <div className="profile-avatar">
                  {userName.charAt(0).toUpperCase()}
                </div>

                <div className="profile-header-details">
                  <h2>{userName}</h2>
                  <p>{userEmail || 'Email not available'}</p>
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

              {passwordSuccess && (
                <p
                  className="password-success-message"
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle size={18} color="#16A34A" />
                  {passwordSuccess}
                </p>
              )}

              {!showPasswordForm ? (
                <button
                  type="button"
                  className="change-password-button"
                  onClick={() => {
                    setShowPasswordForm(true)
                    setPasswordError('')
                    setPasswordSuccess('')
                  }}
                >
                  Change Password
                </button>
              ) : (
                <div className="change-password-form">
                  <h3>Change Password</h3>

                  {passwordError && (
                    <p className="password-error-message" role="alert">
                      {passwordError}
                    </p>
                  )}

                  <input
                    type="password"
                    placeholder="Current Password"
                    aria-label="Current Password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    disabled={isChangingPassword}
                  />

                  <input
                    type="password"
                    placeholder="New Password"
                    aria-label="New Password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isChangingPassword}
                  />

                  <input
                    type="password"
                    placeholder="Confirm New Password"
                    aria-label="Confirm New Password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={isChangingPassword}
                  />

                  <div className="password-form-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasswordForm(false)
                        resetPasswordForm()
                      }}
                      disabled={isChangingPassword}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      onClick={handlePasswordValidation}
                      disabled={isChangingPassword}
                    >
                      {isChangingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </div>
              )}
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

              {displayedNotes.length === 0 ? (
                <div className="empty-notes">
                  <h3>
                    {activeView === 'Trash'
                      ? 'Your trash is empty.'
                      : activeView === 'Favourites'
                        ? 'No favourite notes yet.'
                        : activeView === 'Pinned Notes'
                          ? 'No pinned notes yet.'
                          : "No notes yet? Let's change that!"}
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
                            {note.tag}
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
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default Dashboard
