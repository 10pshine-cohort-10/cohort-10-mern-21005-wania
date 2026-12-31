import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { X, Plus, Pin, Tags } from 'lucide-react'
import DOMPurify from 'dompurify'

import {
  createNote,
  updateNote,
  togglePin,
  type Note,
} from '../services/noteService'

import { getCurrentUser } from '../services/authService'

import NoteEditor from '../components/NoteEditor'
import '../styles/CreateNote.css'

type PaperColour = {
  name: string
  value: string
}

const paperColours: PaperColour[] = [
  { name: 'White', value: 'white' },
  { name: 'Blue', value: 'blue' },
  { name: 'Yellow', value: 'yellow' },
  { name: 'Pink', value: 'pink' },
  { name: 'Green', value: 'green' },
  { name: 'Purple', value: 'purple' },
]

const paperStyles = ['Plain', 'Dotted', 'Lined', 'Grid']
const defaultTags = ['Study', 'Personal', 'Work', 'Ideas']
const customTagsPrefix = 'paperly-custom-tags'
const oldCustomTagsKey = 'paperly-custom-tags'

function getUniqueCustomTags(tags: string[]) {
  const uniqueTags: string[] = []

  tags.forEach((item) => {
    const trimmedTag = item.trim()

    if (
      trimmedTag &&
      !defaultTags.some(
        (tag) => tag.toLowerCase() === trimmedTag.toLowerCase()
      ) &&
      !uniqueTags.some(
        (tag) => tag.toLowerCase() === trimmedTag.toLowerCase()
      )
    ) {
      uniqueTags.push(trimmedTag)
    }
  })

  return uniqueTags
}

function getSavedCustomTags(storageKey: string) {
  const savedTags = localStorage.getItem(storageKey)

  if (!savedTags) return []

  try {
    const parsedTags = JSON.parse(savedTags)

    if (!Array.isArray(parsedTags)) return []

    return getUniqueCustomTags(
      parsedTags.filter(
        (tag): tag is string => typeof tag === 'string'
      )
    )
  } catch {
    return []
  }
}

function CreateNote() {
  const navigate = useNavigate()
  const location = useLocation()

  const editorRef = useRef<HTMLDivElement>(null)
  const isSaving = useRef(false)
  const isMounted = useRef(true)
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const addTagButtonRef = useRef<HTMLButtonElement>(null)
  const tagPopupRef = useRef<HTMLDivElement>(null)
  const wasTagPopupOpen = useRef(false)

  const existingNote = location.state?.note as Note | undefined

  const [title, setTitle] = useState(existingNote?.title || '')
  const [tag, setTag] = useState(existingNote?.tag ?? 'Personal')
  const [customTags, setCustomTags] = useState<string[]>([])
  const [customTagsKey, setCustomTagsKey] = useState('')
  const [customTagsError, setCustomTagsError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [paperStyle, setPaperStyle] = useState(
    existingNote?.paperStyle || 'Plain'
  )
  const [paperColour, setPaperColour] = useState(
    existingNote?.color || 'white'
  )
  const [pinned, setPinned] = useState(existingNote?.pinned || false)

  const [isTagPopupOpen, setIsTagPopupOpen] = useState(false)
  const [newTagName, setNewTagName] = useState('')

  const [titleError, setTitleError] = useState('')
  const [notification, setNotification] = useState('')
  const [notificationType, setNotificationType] = useState<
    'error' | 'success'
  >('error')
  const [isSavingNote, setIsSavingNote] = useState(false)

  useEffect(() => {
    isMounted.current = true

    return () => {
      isMounted.current = false

      if (navigationTimer.current !== null) {
        window.clearTimeout(navigationTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    if (isTagPopupOpen) {
      wasTagPopupOpen.current = true
      return
    }

    if (wasTagPopupOpen.current) {
      addTagButtonRef.current?.focus()
      wasTagPopupOpen.current = false
    }
  }, [isTagPopupOpen])

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = DOMPurify.sanitize(
        existingNote?.content || '',
        { ADD_ATTR: ['contenteditable'] }
      )
    }
  }, [existingNote])

  useEffect(() => {
    let isActive = true

    const loadCustomTags = async () => {
      setCustomTagsError('')

      try {
        const user = await getCurrentUser()

        if (!isActive) return

        const storageKey = `${customTagsPrefix}-${user.id}`
        const savedTags = getSavedCustomTags(storageKey)

        const noteTags = existingNote?.tag
          ? [...savedTags, existingNote.tag]
          : savedTags

        setCustomTagsKey(storageKey)
        setCustomTags(getUniqueCustomTags(noteTags))

        localStorage.removeItem(oldCustomTagsKey)
      } catch {
        if (!isActive) return

        setCustomTagsKey('')
        setCustomTags(
          getUniqueCustomTags(
            existingNote?.tag ? [existingNote.tag] : []
          )
        )
        setCustomTagsError(
          'Unable to load your custom tags. Please try again.'
        )
      }
    }

    loadCustomTags()

    return () => {
      isActive = false
    }
  }, [existingNote?.tag, retryCount])

  useEffect(() => {
    if (!customTagsKey) return

    localStorage.setItem(
      customTagsKey,
      JSON.stringify(customTags)
    )
  }, [customTags, customTagsKey])

  useEffect(() => {
    if (!notification) return

    const timer = window.setTimeout(() => {
      setNotification('')
    }, 1500)

    return () => window.clearTimeout(timer)
  }, [notification])

  const addTag = () => {
    setNewTagName('')
    setIsTagPopupOpen(true)
  }

  const handleTagPopupKeyDown = (
    event: KeyboardEvent<HTMLDivElement>
  ) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setIsTagPopupOpen(false)
      return
    }

    if (event.key !== 'Tab') return

    const focusableElements =
      tagPopupRef.current?.querySelectorAll<HTMLElement>(
        'input:not([disabled]), button:not([disabled])'
      )

    if (!focusableElements?.length) return

    const firstElement = focusableElements[0]
    const lastElement = focusableElements[focusableElements.length - 1]

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault()
      lastElement.focus()
    } else if (
      !event.shiftKey &&
      document.activeElement === lastElement
    ) {
      event.preventDefault()
      firstElement.focus()
    }
  }

  const saveNewTag = () => {
    const trimmedTag = newTagName.trim()

    if (!trimmedTag) return

    const existingTag = [...defaultTags, ...customTags].find(
      (item) => item.toLowerCase() === trimmedTag.toLowerCase()
    )

    if (existingTag) {
      setTag(existingTag)
      setIsTagPopupOpen(false)
      return
    }

    setCustomTags((current) =>
      getUniqueCustomTags([...current, trimmedTag])
    )

    setTag(trimmedTag)
    setIsTagPopupOpen(false)
  }

  const saveNote = async () => {
    if (isSaving.current) return

    const editor = editorRef.current
    const textContent = editor?.innerText.trim() || ''

    const hasContent =
      textContent.length > 0 ||
      Boolean(editor?.querySelector('img, input[type="checkbox"]'))

    setTitleError('')
    setNotification('')

    if (!title.trim() && !hasContent) {
      setNotificationType('error')
      setNotification('Please enter something to save.')
      return
    }

    if (!title.trim()) {
      setTitleError('Please enter a title.')
      return
    }

    editor?.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]'
    ).forEach((checkbox) => {
      if (checkbox.checked) {
        checkbox.setAttribute('checked', 'checked')
      } else {
        checkbox.removeAttribute('checked')
      }
    })

    const content = editor?.innerHTML || ''

    const noteData = {
      title: title.trim(),
      content,
      tag,
      color: paperColour,
      paperStyle,
    }

    isSaving.current = true
    setIsSavingNote(true)

    try {
      let pinUpdateFailed = false

      if (existingNote) {
        await updateNote(
          existingNote.id,
          noteData,
          existingNote.version
        )

        if (existingNote.pinned !== pinned) {
          try {
            await togglePin(
              existingNote.id,
              pinned,
              existingNote.version + 1
            )
          } catch {
            pinUpdateFailed = true
          }
        }
      } else {
        const result = await createNote(noteData)

        if (pinned && result.noteId) {
          try {
            await togglePin(result.noteId, true, 1)
          } catch {
            pinUpdateFailed = true
          }
        }
      }

      if (!isMounted.current) return

      setNotificationType(pinUpdateFailed ? 'error' : 'success')
      setNotification(
        pinUpdateFailed
          ? 'Note saved, but pin status could not be updated. You can change it from the dashboard.'
          : 'Note saved successfully!'
      )

      navigationTimer.current = window.setTimeout(() => {
        if (isMounted.current) {
          navigate('/dashboard')
        }
      }, 500)
    } catch (error) {
      if (!isMounted.current) return

      isSaving.current = false
      setIsSavingNote(false)

      setNotificationType('error')
      setNotification(
        error instanceof Error
          ? error.message
          : 'Unable to save your note.'
      )
    }
  }

  return (
    <>
      <main className="create-note-page">
        <div className="create-note-container">
          {notification && (
            <div
              className={`note-notification ${notificationType}`}
              role="alert"
            >
              {notification}
            </div>
          )}

          <header className="create-note-header">
            <div>
              <h1>{existingNote ? 'Edit Note' : 'Create New Note'}</h1>
              <p>Write down your thoughts and ideas.</p>
            </div>

            <button
              className="create-note-close"
              type="button"
              aria-label="Close"
              onClick={() => navigate('/dashboard')}
              disabled={isSavingNote}
            >
              <X size={22} />
            </button>
          </header>

          <input
            className="note-title-input"
            type="text"
            placeholder="Enter note title..."
            value={title}
            disabled={isSavingNote}
            onChange={(event) => {
              setTitle(event.target.value)
              setTitleError('')
            }}
          />

          {titleError && (
            <p className="title-error" role="alert">
              {titleError}
            </p>
          )}

          <div className="note-details-row">
            <div className="tag-options">
              <select
                aria-label="Choose tag"
                value={tag}
                disabled={isSavingNote}
                onChange={(event) => setTag(event.target.value)}
              >
                <option value="">No Tag</option>

                {[...defaultTags, ...customTags].map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <button
                ref={addTagButtonRef}
                className="add-tag-button"
                type="button"
                onClick={addTag}
                disabled={isSavingNote || !customTagsKey}
              >
                <Plus size={15} />
                Add tag
              </button>

              {customTagsError && (
                <div className="custom-tags-error" role="alert">
                  <p>{customTagsError}</p>
                  <button
                    type="button"
                    onClick={() => setRetryCount((count) => count + 1)}
                    disabled={isSavingNote}
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            <button
              className={`pin-note-button ${pinned ? 'selected' : ''}`}
              type="button"
              aria-pressed={pinned}
              onClick={() => setPinned((current) => !current)}
              disabled={isSavingNote}
            >
              <Pin size={17} fill={pinned ? 'currentColor' : 'none'} />
              {pinned ? 'Pinned' : 'Pin'}
            </button>
          </div>

          <div className="note-appearance">
            <div className="appearance-option">
              <label htmlFor="paper-theme">Theme</label>

              <div className="theme-select-wrapper">
                <select
                  id="paper-theme"
                  value={paperStyle}
                  disabled={isSavingNote}
                  onChange={(event) => setPaperStyle(event.target.value)}
                >
                  {paperStyles.map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="appearance-option colour-option">
              <span>Background Colour</span>

              <div className="paper-colours">
                {paperColours.map((colour) => (
                  <button
                    key={colour.value}
                    type="button"
                    className={`paper-colour ${colour.value} ${
                      paperColour === colour.value ? 'active' : ''
                    }`}
                    aria-label={`${colour.name} background`}
                    aria-pressed={paperColour === colour.value}
                    onClick={() => setPaperColour(colour.value)}
                    disabled={isSavingNote}
                  />
                ))}
              </div>
            </div>
          </div>

          <NoteEditor
            editorRef={editorRef}
            paperColour={paperColour}
            paperStyle={paperStyle}
            disabled={isSavingNote}
          />

          <footer className="create-note-footer">
            <button
              className="cancel-note-button"
              type="button"
              onClick={() => navigate('/dashboard')}
              disabled={isSavingNote}
            >
              Cancel
            </button>

            <button
              className="save-note-button"
              type="button"
              onClick={saveNote}
              disabled={isSavingNote}
            >
              {isSavingNote ? 'Saving...' : 'Save Note'}
            </button>
          </footer>
        </div>
      </main>

      {isTagPopupOpen &&
        createPortal(
          <div className="tag-popup-overlay">
            <div
              ref={tagPopupRef}
              className="tag-popup"
              role="dialog"
              aria-modal="true"
              aria-labelledby="tag-popup-title"
              onKeyDown={handleTagPopupKeyDown}
            >
              <div className="tag-popup-heading">
                <Tags size={20} />
                <h2 id="tag-popup-title">Create a tag</h2>
              </div>

              <div className="tag-popup-field">
                <label htmlFor="new-tag-name">TAG NAME</label>

                <input
                  id="new-tag-name"
                  type="text"
                  value={newTagName}
                  onChange={(event) => setNewTagName(event.target.value)}
                  autoFocus
                />
              </div>

              <div className="tag-popup-buttons">
                <button
                  type="button"
                  className="tag-popup-cancel"
                  onClick={() => setIsTagPopupOpen(false)}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="tag-popup-save"
                  onClick={saveNewTag}
                  disabled={!newTagName.trim()}
                >
                  Save
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

export default CreateNote
