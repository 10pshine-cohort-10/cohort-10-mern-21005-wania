import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Palette,
  Highlighter,
  List,
  ListOrdered,
  ListChecks,
  Undo,
  Redo,
} from 'lucide-react'

type ToolbarMenu = 'heading' | 'font' | 'size' | 'highlight' | null

type NoteEditorProps = {
  editorRef: RefObject<HTMLDivElement | null>
  paperColour: string
  paperStyle: string
  disabled: boolean
}

function NoteEditor({
  editorRef,
  paperColour,
  paperStyle,
  disabled,
}: NoteEditorProps) {
  const savedRangeRef = useRef<Range | null>(null)
  const [openMenu, setOpenMenu] = useState<ToolbarMenu>(null)

  useEffect(() => {
    const editor = editorRef.current

    if (!editor) return

    const checkboxes = editor.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]'
    )

    checkboxes.forEach((checkbox) => {
      checkbox.disabled = disabled
    })
  }, [disabled, editorRef])

  const saveSelection = () => {
    if (disabled) return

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
    if (disabled) return false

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

    const selectedContent = range.cloneContents()
    const container = document.createElement('div')
    const span = document.createElement('span')

    container.appendChild(selectedContent)

    const checkboxes = container.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]'
    )

    checkboxes.forEach((checkbox) => {
      if (checkbox.checked) {
        checkbox.setAttribute('checked', '')
      } else {
        checkbox.removeAttribute('checked')
      }
    })

    const styleProperties = Object.keys(styles)

    container.querySelectorAll('*').forEach((element) => {
      const child = element as HTMLElement

      styleProperties.forEach((property) => {
        const cssProperty = property.replace(
          /[A-Z]/g,
          (letter: string) => `-${letter.toLowerCase()}`
        )

        child.style.removeProperty(cssProperty)
      })
    })

    Object.assign(span.style, styles)

    while (container.firstChild) {
      span.appendChild(container.firstChild)
    }

    document.execCommand(
      'insertHTML',
      false,
      `<span data-note-editor-start="true">&#8203;</span>${span.outerHTML}<span data-note-editor-end="true">&#8203;</span>`
    )

    const startMarker = editor.querySelector(
      '[data-note-editor-start="true"]'
    )
    const endMarker = editor.querySelector(
      '[data-note-editor-end="true"]'
    )

    if (startMarker && endMarker) {
      const newRange = document.createRange()

      newRange.setStartAfter(startMarker)
      newRange.setEndBefore(endMarker)

      startMarker.remove()
      endMarker.remove()

      selection.removeAllRanges()
      selection.addRange(newRange)
    }

    saveSelection()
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
    if (disabled) return

    setOpenMenu((current) => current === menu ? null : menu)
  }

  const addChecklist = () => {
    runFormat(
      'insertHTML',
      '<input type="checkbox" contenteditable="false" />&nbsp;<br>'
    )
  }

  return (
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
            disabled={disabled}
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
                  disabled={disabled}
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
            disabled={disabled}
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
                  disabled={disabled}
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
            disabled={disabled}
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
                  disabled={disabled}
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
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('bold')}
        >
          <Bold size={16} />
        </button>

        <button
          type="button"
          title="Italic"
          aria-label="Italic"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('italic')}
        >
          <Italic size={16} />
        </button>

        <button
          type="button"
          title="Underline"
          aria-label="Underline"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('underline')}
        >
          <Underline size={16} />
        </button>

        <button
          type="button"
          title="Strikethrough"
          aria-label="Strikethrough"
          disabled={disabled}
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
            disabled={disabled}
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
            disabled={disabled}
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
                  disabled={disabled}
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
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('insertUnorderedList')}
        >
          <List size={16} />
        </button>

        <button
          type="button"
          title="Numbered List"
          aria-label="Numbered List"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('insertOrderedList')}
        >
          <ListOrdered size={16} />
        </button>

        <button
          type="button"
          title="Checklist"
          aria-label="Checklist"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={addChecklist}
        >
          <ListChecks size={16} />
        </button>

        <span className="toolbar-divider" />

        <button
          type="button"
          title="Undo"
          aria-label="Undo"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('undo')}
        >
          <Undo size={16} />
        </button>

        <button
          type="button"
          title="Redo"
          aria-label="Redo"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runFormat('redo')}
        >
          <Redo size={16} />
        </button>
      </div>

      <div
        ref={editorRef}
        className="note-writing-area"
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-placeholder="Start writing your note..."
        onMouseUp={saveSelection}
        onKeyUp={saveSelection}
        onClick={() => setOpenMenu(null)}
        onInput={saveSelection}
      />
    </div>
  )
}

export default NoteEditor
