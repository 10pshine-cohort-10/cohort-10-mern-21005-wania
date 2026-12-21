
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  X,
  Plus,
  Pin,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Palette,
  Highlighter,
  List,
  ListOrdered,
  ListChecks,
  Link,
  Undo,
  Redo,
} from 'lucide-react'

import {
  createNote,
  updateNote,
  togglePin,
  type Note,
} from '../services/noteService'

import './CreateNote.css'

type PaperColour = {
  name: string
  value: string
}

type ToolbarMenu = 'heading' | 'font' | 'size' | 'highlight' | null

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

function CreateNote() {
  const navigate = useNavigate()
  const location = useLocation()

  const editorRef = useRef<HTMLDivElement>(null)
  const savedRangeRef = useRef<Range | null>(null)
  const isSaving = useRef(false)

  const existingNote = location.state?.note as Note | undefined

  const [title, setTitle] = useState(existingNote?.title || '')
  const [tag, setTag] = useState(existingNote?.tag || 'Personal')
  const [customTags, setCustomTags] = useState<string[]>([])
  const [paperStyle, setPaperStyle] = useState(
    existingNote?.paperStyle || 'Plain'
  )
  const [paperColour, setPaperColour] = useState(
    existingNote?.color || 'white'
  )
  const [pinned, setPinned] = useState(existingNote?.pinned || false)
  const [openMenu, setOpenMenu] = useState<ToolbarMenu>(null)

  const [titleError, setTitleError] = useState('')
  const [notification, setNotification] = useState('')
  const [notificationType, setNotificationType] = useState<
    'error' | 'success'
  >('error')
  const [isSavingNote, setIsSavingNote] = useState(false)

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = existingNote?.content || ''
      savedRangeRef.current = null
    }
  }, [existingNote])

  useEffect(() => {
    if (!notification) return

    const timer = window.setTimeout(() => {
      setNotification('')
    }, 500)

    return () => window.clearTimeout(timer)
  }, [notification])

  const saveSelection = () => {
    const selection = window.getSelection()
    const editor = editorRef.current

    if (
      selection &&
      selection.rangeCount > 0 &&
      selection.anchorNode &&
      selection.focusNode &&
      editor?.contains(selection.anchorNode) &&
      editor.contains(selection.focusNode)
    ) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange()
    }
  }

  const restoreSelection = () => {
    const editor = editorRef.current
    const selection = window.getSelection()
    const savedRange = savedRangeRef.current

    if (!editor || !selection || !savedRange) return false

    if (!editor.contains(savedRange.commonAncestorContainer)) {
      savedRangeRef.current = null
      return false
    }

    editor.focus()
    selection.removeAllRanges()
    selection.addRange(savedRange)

    return true
  }

  const runFormat = (command: string, value?: string) => {
    if (!restoreSelection()) return

    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand(command, false, value)

    saveSelection()
  }

  const applyTextStyle = (styles: Partial<CSSStyleDeclaration>) => {
    if (!restoreSelection()) return

    const selection = window.getSelection()
    const editor = editorRef.current

    if (!selection || !editor || selection.rangeCount === 0) return

    const range = selection.getRangeAt(0)

    if (
      range.collapsed ||
      !editor.contains(range.commonAncestorContainer)
    ) {
      return
    }

    const selectedContent = range.extractContents()
    const span = document.createElement('span')

    Object.assign(span.style, styles)
    span.appendChild(selectedContent)
    range.insertNode(span)

    const newRange = document.createRange()
    newRange.selectNodeContents(span)

    selection.removeAllRanges()
    selection.addRange(newRange)

    savedRangeRef.current = newRange.cloneRange()
  }

  const applyHighlight = (colour: string) => {
    if (!restoreSelection()) return

    document.execCommand('styleWithCSS', false, 'true')

    const success = document.execCommand(
      'hiliteColor',
      false,
      colour
    )

    if (!success) {
      document.execCommand('backColor', false, colour)
    }

    saveSelection()
  }

  const removeHighlight = () => {
    if (!restoreSelection()) return

    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand('hiliteColor', false, 'transparent')
    document.execCommand('backColor', false, 'transparent')

    saveSelection()
  }

  const toggleMenu = (menu: Exclude<ToolbarMenu, null>) => {
    setOpenMenu((current) => current === menu ? null : menu)
  }

  const addTag = () => {
    const newTag = window.prompt('Enter a tag name')
    const trimmedTag = newTag?.trim()

    if (trimmedTag) {
      setCustomTags((current) =>
        current.includes(trimmedTag) ? current : [...current, trimmedTag]
      )
      setTag(trimmedTag)
    }
  }

  const addChecklist = () => {
    runFormat(
      'insertHTML',
      '<input type="checkbox" contenteditable="false" />&nbsp;<br>'
    )
  }

  const addLink = () => {
    const url = window.prompt('Enter the link URL')

    if (!url?.trim()) return

    try {
      const parsedUrl = new URL(url.trim())

      if (!['http:', 'https:', 'mailto:'].includes(parsedUrl.protocol)) {
        throw new Error('Invalid link')
      }

      runFormat('createLink', parsedUrl.href)
    } catch {
      setNotificationType('error')
      setNotification(
        'Please enter a valid HTTP, HTTPS, or email link.'
      )
    }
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
        await updateNote(existingNote.id, noteData)

        if (existingNote.pinned !== pinned) {
          try {
            await togglePin(existingNote.id, pinned)
          } catch {
            pinUpdateFailed = true
          }
        }
      } else {
        const result = await createNote(noteData)

        if (pinned && result.noteId) {
          try {
            await togglePin(result.noteId, true)
          } catch {
            pinUpdateFailed = true
          }
        }
      }

      setNotificationType(pinUpdateFailed ? 'error' : 'success')
      setNotification(
        pinUpdateFailed
          ? 'Note saved, but pin status could not be updated. You can change it from the dashboard.'
          : 'Note saved successfully!'
      )

      window.setTimeout(() => {
        navigate('/dashboard')
      }, 500)
    } catch (error) {
      setNotificationType('error')
      setNotification(
        error instanceof Error
          ? error.message
          : 'Unable to save your note.'
      )
    } finally {
      isSaving.current = false
      setIsSavingNote(false)
    }
  }

  return (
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
          >
            <X size={22} />
          </button>
        </header>

        <input
          className="note-title-input"
          type="text"
          placeholder="Enter note title..."
          value={title}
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
              onChange={(event) => setTag(event.target.value)}
            >
              {[...defaultTags, ...customTags].map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <button
              className="add-tag-button"
              type="button"
              onClick={addTag}
            >
              <Plus size={15} />
              Add tag
            </button>
          </div>

          <button
            className={`pin-note-button ${pinned ? 'selected' : ''}`}
            type="button"
            aria-pressed={pinned}
            onClick={() => setPinned((current) => !current)}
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
                />
              ))}
            </div>
          </div>
        </div>

        <div
          className={`note-editor paper-${paperColour} theme-${paperStyle.toLowerCase()}`}
        >
          <div
            className="editor-toolbar"
            onMouseDown={saveSelection}
          >
            <div className="toolbar-dropdown-wrap">
              <button
                type="button"
                className="toolbar-icon-button"
                title="Heading"
                aria-label="Heading"
                aria-expanded={openMenu === 'heading'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleMenu('heading')}
              >
                <span className="toolbar-letter-icon">H</span>
              </button>

              {openMenu === 'heading' && (
                <div className="toolbar-dropdown">
                  {[
                    { label: 'Normal', value: 'P' },
                    { label: 'Heading 1', value: 'H1' },
                    { label: 'Heading 2', value: 'H2' },
                    { label: 'Heading 3', value: 'H3' },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.value}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        runFormat('formatBlock', item.value)
                        setOpenMenu(null)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="toolbar-dropdown-wrap">
              <button
                type="button"
                className="toolbar-icon-button"
                title="Font"
                aria-label="Font"
                aria-expanded={openMenu === 'font'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleMenu('font')}
              >
                <span className="toolbar-letter-icon">T</span>
              </button>

              {openMenu === 'font' && (
                <div className="toolbar-dropdown">
                  {[
                    { label: 'Arial', value: 'Arial' },
                    { label: 'Georgia', value: 'Georgia' },
                    { label: 'Times New Roman', value: 'Times New Roman' },
                    { label: 'Monospace', value: 'Courier New' },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.value}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        applyTextStyle({ fontFamily: item.value })
                        setOpenMenu(null)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="toolbar-dropdown-wrap">
              <button
                type="button"
                className="toolbar-icon-button"
                title="Font Size"
                aria-label="Font Size"
                aria-expanded={openMenu === 'size'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleMenu('size')}
              >
                <span className="toolbar-letter-icon">A↕</span>
              </button>

              {openMenu === 'size' && (
                <div className="toolbar-dropdown">
                  {['12px', '14px', '18px', '24px'].map((size) => (
                    <button
                      type="button"
                      key={size}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        applyTextStyle({ fontSize: size })
                        setOpenMenu(null)
                      }}
                    >
                      {size.replace('px', '')}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className="toolbar-divider" />

            <button
              type="button"
              title="Bold"
              aria-label="Bold"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('bold')}
            >
              <Bold size={16} />
            </button>

            <button
              type="button"
              title="Italic"
              aria-label="Italic"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('italic')}
            >
              <Italic size={16} />
            </button>

            <button
              type="button"
              title="Underline"
              aria-label="Underline"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('underline')}
            >
              <Underline size={16} />
            </button>

            <button
              type="button"
              title="Strikethrough"
              aria-label="Strikethrough"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('strikeThrough')}
            >
              <Strikethrough size={16} />
            </button>

            <span className="toolbar-divider" />

            <label className="toolbar-colour" title="Font Color">
              <Palette size={17} />
              <input
                type="color"
                aria-label="Font Color"
                onChange={(event) =>
                  applyTextStyle({ color: event.target.value })
                }
              />
            </label>

            <div className="toolbar-dropdown-wrap">
              <button
                type="button"
                className="toolbar-icon-button"
                title="Highlight"
                aria-label="Highlight"
                aria-expanded={openMenu === 'highlight'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleMenu('highlight')}
              >
                <Highlighter size={17} />
              </button>

              {openMenu === 'highlight' && (
                <div className="toolbar-dropdown">
                  {[
                    { label: 'Yellow', value: '#fff29a' },
                    { label: 'Green', value: '#bcecc5' },
                    { label: 'Pink', value: '#f8c9d8' },
                    { label: 'Blue', value: '#c6e2ff' },
                    { label: 'No Highlight', value: 'none' },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.value}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        if (item.value === 'none') {
                          removeHighlight()
                        } else {
                          applyHighlight(item.value)
                        }

                        setOpenMenu(null)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className="toolbar-divider" />

            <button
              type="button"
              title="Bullet List"
              aria-label="Bullet List"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('insertUnorderedList')}
            >
              <List size={16} />
            </button>

            <button
              type="button"
              title="Numbered List"
              aria-label="Numbered List"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('insertOrderedList')}
            >
              <ListOrdered size={16} />
            </button>

            <button
              type="button"
              title="Checklist"
              aria-label="Checklist"
              onMouseDown={(event) => event.preventDefault()}
              onClick={addChecklist}
            >
              <ListChecks size={16} />
            </button>

            <button
              type="button"
              title="Insert Link"
              aria-label="Insert Link"
              onMouseDown={(event) => event.preventDefault()}
              onClick={addLink}
            >
              <Link size={16} />
            </button>

            <span className="toolbar-divider" />

            <button
              type="button"
              title="Undo"
              aria-label="Undo"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('undo')}
            >
              <Undo size={16} />
            </button>

            <button
              type="button"
              title="Redo"
              aria-label="Redo"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat('redo')}
            >
              <Redo size={16} />
            </button>
          </div>

          <div
            ref={editorRef}
            className="note-writing-area"
            contentEditable
            suppressContentEditableWarning
            data-placeholder="Start writing your note..."
            onMouseUp={saveSelection}
            onKeyUp={saveSelection}
            onClick={() => setOpenMenu(null)}
            onInput={saveSelection}
          />
        </div>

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
  )
}

export default CreateNote
