import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals'
import '@testing-library/jest-dom/jest-globals'

import { useRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import NoteEditor from '../../src/components/NoteEditor'

function renderEditor(disabled = false) {
  function TestEditor() {
    const editorRef = useRef<HTMLDivElement>(null)

    return (
      <NoteEditor
        editorRef={editorRef}
        paperColour="blue"
        paperStyle="Plain"
        disabled={disabled}
      />
    )
  }

  return render(<TestEditor />)
}

function selectEditorText() {
  const editor = document.querySelector('.note-writing-area')!
  editor.textContent = 'Test note'

  const range = document.createRange()
  range.selectNodeContents(editor)

  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)

  fireEvent.mouseUp(editor)

  return editor
}

beforeEach(() => {
  document.execCommand = jest.fn(
    (command: string, _showUI?: boolean, value?: string) => {
      if (command === 'insertHTML' && value) {
        const selection = window.getSelection()

        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0)
          const fragment = range.createContextualFragment(value)
          const lastNode = fragment.lastChild

          range.deleteContents()
          range.insertNode(fragment)

          if (lastNode) {
            range.setStartAfter(lastNode)
            range.collapse(true)

            selection.removeAllRanges()
            selection.addRange(range)
          }
        }
      }

      return true
    }
  )
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('NoteEditor Component', () => {
  test('should display the editor', () => {
    renderEditor()

    expect(
      document.querySelector('.note-writing-area')
    ).toBeInTheDocument()
  })

  test('should apply the correct paper colour and style', () => {
    renderEditor()

    expect(document.querySelector('.note-editor')).toHaveClass(
      'paper-blue',
      'theme-plain'
    )
  })

  test('should display the formatting buttons', () => {
    renderEditor()

    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Italic' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Underline' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Strikethrough' })).toBeInTheDocument()
  })

  test('should open and close the heading menu', () => {
    renderEditor()

    const headingButton = screen.getByRole('button', { name: 'Heading' })

    fireEvent.click(headingButton)

    expect(screen.getByRole('button', { name: 'Heading 1' })).toBeInTheDocument()

    fireEvent.click(headingButton)

    expect(screen.queryByRole('button', { name: 'Heading 1' })).not.toBeInTheDocument()
  })

  test('should apply heading formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Heading' }))
    fireEvent.click(screen.getByRole('button', { name: 'Heading 1' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'formatBlock',
      false,
      'H1'
    )
  })

  test('should apply bold formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Bold' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'bold',
      false,
      undefined
    )
  })

  test('should apply italic formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Italic' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'italic',
      false,
      undefined
    )
  })

  test('should apply underline formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Underline' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'underline',
      false,
      undefined
    )
  })

  test('should apply strikethrough formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Strikethrough' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'strikeThrough',
      false,
      undefined
    )
  })

  test('should display the font menu options', () => {
    renderEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Font' }))

    expect(screen.getByRole('button', { name: 'Arial' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Georgia' })).toBeInTheDocument()
  })

  test('should apply the selected font', () => {
    renderEditor()
    const editor = selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Font' }))
    fireEvent.click(screen.getByRole('button', { name: 'Arial' }))

    expect(editor.querySelector('span')).toHaveStyle({
      fontFamily: 'Arial',
    })
  })

  test('should apply the selected font size', () => {
    renderEditor()
    const editor = selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Font Size' }))
    fireEvent.click(screen.getByRole('button', { name: '18' }))

    expect(editor.querySelector('span')).toHaveStyle({
      fontSize: '18px',
    })
  })

  test('should apply font family and font size to the same selection', () => {
    renderEditor()
    const editor = selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Font' }))
    fireEvent.click(screen.getByRole('button', { name: 'Arial' }))

    fireEvent.click(screen.getByRole('button', { name: 'Font Size' }))
    fireEvent.click(screen.getByRole('button', { name: '18' }))

    const spans = editor.querySelectorAll('span')

    expect(
      Array.from(spans).some((span) => span.style.fontFamily === 'Arial')
    ).toBe(true)

    expect(
      Array.from(spans).some((span) => span.style.fontSize === '18px')
    ).toBe(true)

    expect(editor.textContent).toContain('Test note')
  })

  test('should apply font colour', () => {
    renderEditor()
    const editor = selectEditorText()

    fireEvent.change(screen.getByLabelText('Font Color'), {
      target: { value: '#ff0000' },
    })

    expect(editor.querySelector('span')).toHaveStyle({
      color: '#ff0000',
    })
  })

  test('should apply two successive font colour changes to the same selection', () => {
    renderEditor()
    const editor = selectEditorText()
    const colorInput = screen.getByLabelText('Font Color')

    fireEvent.change(colorInput, {
      target: { value: '#ff0000' },
    })

    fireEvent.change(colorInput, {
      target: { value: '#0000ff' },
    })

    const textSpan = Array.from(
      editor.querySelectorAll<HTMLSpanElement>('span')
    ).find((span) => span.textContent === 'Test note')

    expect(textSpan).toBeDefined()

    expect(textSpan).toHaveStyle({
      color: 'rgb(0, 0, 255)',
    })

    expect(
      Array.from(
        textSpan!.querySelectorAll<HTMLElement>('*')
      ).some((element) => element.style.color === 'rgb(255, 0, 0)')
    ).toBe(false)

    expect(editor.textContent).toContain('Test note')
  })

  test('should open the highlight menu', () => {
    renderEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))

    expect(screen.getByRole('button', { name: 'Yellow' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Green' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No Highlight' })).toBeInTheDocument()
  })

  test('should apply text highlighting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yellow' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'hiliteColor',
      false,
      '#fff29a'
    )
  })

  test('should remove text highlighting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
    fireEvent.click(screen.getByRole('button', { name: 'No Highlight' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'hiliteColor',
      false,
      'transparent'
    )

    expect(document.execCommand).toHaveBeenCalledWith(
      'backColor',
      false,
      'transparent'
    )
  })

  test('should use backColor when highlighting is not supported', () => {
    document.execCommand = jest.fn(
      (command: string) => command !== 'hiliteColor'
    )

    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yellow' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'backColor',
      false,
      '#fff29a'
    )
  })

  test('should apply bullet list formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Bullet List' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'insertUnorderedList',
      false,
      undefined
    )
  })

  test('should apply numbered list formatting', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Numbered List' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'insertOrderedList',
      false,
      undefined
    )
  })

  test('should insert a checklist', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Checklist' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'insertHTML',
      false,
      '<input type="checkbox" contenteditable="false" />&nbsp;<br>'
    )
  })

  test('should trigger undo and redo commands', () => {
    renderEditor()
    selectEditorText()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'undo',
      false,
      undefined
    )

    fireEvent.click(screen.getByRole('button', { name: 'Redo' }))

    expect(document.execCommand).toHaveBeenCalledWith(
      'redo',
      false,
      undefined
    )
  })

  test('should disable the toolbar when the editor is disabled', () => {
    renderEditor(true)

    expect(
      screen.getByRole('button', { name: 'Bold' }),
    ).toBeDisabled()

    expect(
      screen.getByRole('button', { name: 'Heading' }),
    ).toBeDisabled()
  })
})
