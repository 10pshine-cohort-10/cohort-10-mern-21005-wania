import { describe, it, beforeEach, afterEach } from 'mocha'
import { expect } from 'chai'
import sinon from 'sinon'
import type {
  ResultSetHeader,
  RowDataPacket,
  FieldPacket,
} from 'mysql2'
import db from '../src/config/notesDatabase'
import {
  createNote,
  getNotes,
  getTrashNotes,
  updateNote,
  toggleFavourite,
  togglePin,
  deleteNote,
  restoreNote,
  permanentlyDeleteNote,
} from '../src/services/noteService'

describe('Note Service', () => {
  let executeStub: sinon.SinonStub<
    Parameters<typeof db.execute>,
    ReturnType<typeof db.execute>
  >

  const updateResult = (
    affectedRows: number
  ): [ResultSetHeader, FieldPacket[]] => [
    { affectedRows } as ResultSetHeader,
    [],
  ]

  const insertResult = (
    insertId: number
  ): [ResultSetHeader, FieldPacket[]] => [
    { insertId } as ResultSetHeader,
    [],
  ]

  const rows = (
    data: object[]
  ): [RowDataPacket[], FieldPacket[]] => [
    data as RowDataPacket[],
    [],
  ]

  beforeEach(() => {
    executeStub = sinon.stub(db, 'execute')
  })

  afterEach(() => {
    sinon.restore()
  })

  const note = {
    title: 'Test Note',
    content: 'This is a test note',
    tag: 'Study',
    color: 'blue',
    paperStyle: 'Plain',
  }

  it('should create a note', async () => {
    try {
      executeStub.resolves(insertResult(25))

      const result = await createNote(7, note)

      expect(result).to.equal(25)
      expect(executeStub.calledOnce).to.equal(true)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('INSERT INTO notes')
      expect(values).to.deep.equal([
        7,
        note.title,
        note.content,
        note.tag,
        note.color,
        note.paperStyle,
      ])
    } catch (error) {
      throw error
    }
  })

  it('should get active notes', async () => {
    try {
      executeStub.resolves(
        rows([
          {
            id: 25,
            user_id: 7,
            title: 'Test Note',
            favourite: 1,
            pinned: 0,
            deleted: 0,
          },
        ])
      )

      const result = await getNotes(7, 3)

      expect(result).to.have.length(1)
      expect(result[0].favourite).to.equal(true)
      expect(result[0].pinned).to.equal(false)
      expect(result[0].deleted).to.equal(false)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('WHERE user_id = ? AND deleted = FALSE')
      expect(values).to.deep.equal([7, 20, 40])
    } catch (error) {
      throw error
    }
  })

  it('should get trashed notes', async () => {
    try {
      executeStub.resolves(
        rows([
          {
            id: 36,
            user_id: 12,
            title: 'Trashed Note',
            favourite: 0,
            pinned: 0,
            deleted: 1,
          },
        ])
      )

      const result = await getTrashNotes(12, 4)

      expect(result).to.have.length(1)
      expect(result[0].deleted).to.equal(true)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('WHERE user_id = ? AND deleted = TRUE')
      expect(values).to.deep.equal([12, 20, 60])
    } catch (error) {
      throw error
    }
  })

  it('should update a note', async () => {
    try {
      executeStub.resolves(updateResult(1))

      const result = await updateNote(7, 25, note, 4)

      expect(result.affectedRows).to.equal(1)
      expect(result.noteFound).to.equal(true)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('WHERE id = ? AND user_id = ?')
      expect(query).to.include('AND deleted = FALSE AND version = ?')
      expect(values).to.deep.equal([
        note.title,
        note.content,
        note.tag,
        note.color,
        note.paperStyle,
        25,
        7,
        4,
      ])
    } catch (error) {
      throw error
    }
  })

  it('should find an existing note when update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([{ id: 25 }]))

      const result = await updateNote(7, 25, note, 4)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(true)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([25, 7])
    } catch (error) {
      throw error
    }
  })

  it('should not find a note when update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([]))

      const result = await updateNote(7, 25, note, 4)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(false)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([25, 7])
    } catch (error) {
      throw error
    }
  })

  it('should mark a note as favourite', async () => {
    try {
      executeStub.resolves(updateResult(1))

      const result = await toggleFavourite(7, 25, true, 4)

      expect(result.affectedRows).to.equal(1)
      expect(result.noteFound).to.equal(true)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('SET favourite = ?, version = version + 1')
      expect(query).to.include('WHERE id = ? AND user_id = ?')
      expect(query).to.include('AND deleted = FALSE AND version = ?')
      expect(values).to.deep.equal([true, 25, 7, 4])
    } catch (error) {
      throw error
    }
  })

  it('should find an existing note when favourite update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([{ id: 32 }]))

      const result = await toggleFavourite(8, 32, true, 5)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(true)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([32, 8])
    } catch (error) {
      throw error
    }
  })

  it('should not find a note when favourite update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([]))

      const result = await toggleFavourite(8, 32, true, 5)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(false)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([32, 8])
    } catch (error) {
      throw error
    }
  })

  it('should pin a note', async () => {
    try {
      executeStub.resolves(updateResult(1))

      const result = await togglePin(12, 36, true, 6)

      expect(result.affectedRows).to.equal(1)
      expect(result.noteFound).to.equal(true)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('SET pinned = ?, version = version + 1')
      expect(query).to.include('WHERE id = ? AND user_id = ?')
      expect(query).to.include('AND deleted = FALSE AND version = ?')
      expect(values).to.deep.equal([true, 36, 12, 6])
    } catch (error) {
      throw error
    }
  })

  it('should find an existing note when pin update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([{ id: 36 }]))

      const result = await togglePin(12, 36, true, 6)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(true)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([36, 12])
    } catch (error) {
      throw error
    }
  })

  it('should not find a note when pin update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([]))

      const result = await togglePin(12, 36, true, 6)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(false)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([36, 12])
    } catch (error) {
      throw error
    }
  })

  it('should move a note to trash', async () => {
    try {
      executeStub.resolves(updateResult(1))

      const result = await deleteNote(7, 25, 4)

      expect(result.affectedRows).to.equal(1)
      expect(result.trashToken).to.be.a('string')
      expect(result.noteFound).to.equal(true)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('SET deleted = TRUE')
      expect(query).to.include('WHERE id = ? AND user_id = ?')
      expect(query).to.include('AND deleted = FALSE AND version = ?')
      expect(values).to.deep.equal([
        result.trashToken,
        25,
        7,
        4,
      ])
    } catch (error) {
      throw error
    }
  })

  it('should find an existing note when trash update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([{ id: 25 }]))

      const result = await deleteNote(7, 25, 4)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(true)
      expect(result.trashToken).to.equal(null)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([25, 7])
    } catch (error) {
      throw error
    }
  })

  it('should not find a note when trash update affects zero rows', async () => {
    try {
      executeStub.onCall(0).resolves(updateResult(0))
      executeStub.onCall(1).resolves(rows([]))

      const result = await deleteNote(7, 25, 4)

      expect(result.affectedRows).to.equal(0)
      expect(result.noteFound).to.equal(false)
      expect(result.trashToken).to.equal(null)
      expect(executeStub.calledTwice).to.equal(true)

      const [query, values] = executeStub.secondCall.args

      expect(query).to.include('SELECT id FROM notes')
      expect(query).to.include(
        'WHERE id = ? AND user_id = ? AND deleted = FALSE'
      )
      expect(values).to.deep.equal([25, 7])
    } catch (error) {
      throw error
    }
  })

  it('should restore a note', async () => {
    try {
      executeStub.resolves(updateResult(1))

      const result = await restoreNote(12, 36, 'restore-token-123')

      expect(result).to.equal(1)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('SET deleted = FALSE')
      expect(query).to.include('WHERE id = ?')
      expect(query).to.include('AND user_id = ?')
      expect(query).to.include('AND deleted = TRUE')
      expect(query).to.include('AND trash_token = ?')
      expect(values).to.deep.equal([
        36,
        12,
        'restore-token-123',
      ])
    } catch (error) {
      throw error
    }
  })

  it('should permanently delete a note', async () => {
    try {
      executeStub.resolves(updateResult(1))

      const result = await permanentlyDeleteNote(
        7,
        25,
        'delete-token-456'
      )

      expect(result).to.equal(1)

      const [query, values] = executeStub.firstCall.args

      expect(query).to.include('DELETE FROM notes')
      expect(query).to.include('WHERE id = ?')
      expect(query).to.include('AND user_id = ?')
      expect(query).to.include('AND deleted = TRUE')
      expect(query).to.include('AND trash_token = ?')
      expect(values).to.deep.equal([
        25,
        7,
        'delete-token-456',
      ])
    } catch (error) {
      throw error
    }
  })
})
