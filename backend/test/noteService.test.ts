import { describe, it, beforeEach, afterEach } from 'mocha'
import { expect } from 'chai'
import sinon from 'sinon'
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
  let executeStub: sinon.SinonStub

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
      executeStub.resolves([{ insertId: 1 }, []] as any)

      const result = await createNote(1, note)

      expect(result).to.equal(1)
    } catch (error) {
      throw error
    }
  })

  it('should get active notes', async () => {
    try {
      executeStub.resolves([
        [{
          id: 1,
          user_id: 1,
          title: 'Test Note',
          favourite: 1,
          pinned: 0,
          deleted: 0,
        }],
        [],
      ] as any)

      const result = await getNotes(1, 1)

      expect(result).to.have.length(1)
      expect(result[0].favourite).to.equal(true)
      expect(result[0].pinned).to.equal(false)
      expect(result[0].deleted).to.equal(false)
    } catch (error) {
      throw error
    }
  })

  it('should get trashed notes', async () => {
    try {
      executeStub.resolves([
        [{
          id: 2,
          user_id: 1,
          title: 'Trashed Note',
          favourite: 0,
          pinned: 0,
          deleted: 1,
        }],
        [],
      ] as any)

      const result = await getTrashNotes(1, 1)

      expect(result).to.have.length(1)
      expect(result[0].deleted).to.equal(true)
    } catch (error) {
      throw error
    }
  })

  it('should update a note', async () => {
    try {
      executeStub.resolves([{ affectedRows: 1 }, []] as any)

      const result = await updateNote(1, 1, note, 1)

      expect(result.affectedRows).to.equal(1)
      expect(result.noteFound).to.equal(true)
    } catch (error) {
      throw error
    }
  })

  it('should mark a note as favourite', async () => {
    try {
      executeStub.resolves([{ affectedRows: 1 }, []] as any)

      const result = await toggleFavourite(1, 1, true, 1)

      expect(result.affectedRows).to.equal(1)
      expect(result.noteFound).to.equal(true)
    } catch (error) {
      throw error
    }
  })

  it('should pin a note', async () => {
    try {
      executeStub.resolves([{ affectedRows: 1 }, []] as any)

      const result = await togglePin(1, 1, true, 1)

      expect(result.affectedRows).to.equal(1)
      expect(result.noteFound).to.equal(true)
    } catch (error) {
      throw error
    }
  })

  it('should move a note to trash', async () => {
    try {
      executeStub.resolves([{ affectedRows: 1 }, []] as any)

      const result = await deleteNote(1, 1, 1)

      expect(result.affectedRows).to.equal(1)
      expect(result.trashToken).to.be.a('string')
      expect(result.noteFound).to.equal(true)
    } catch (error) {
      throw error
    }
  })

  it('should restore a note', async () => {
    try {
      executeStub.resolves([{ affectedRows: 1 }, []] as any)

      const result = await restoreNote(1, 1, 'test-token')

      expect(result).to.equal(1)
    } catch (error) {
      throw error
    }
  })

  it('should permanently delete a note', async () => {
    try {
      executeStub.resolves([{ affectedRows: 1 }, []] as any)

      const result = await permanentlyDeleteNote(1, 1, 'test-token')

      expect(result).to.equal(1)
    } catch (error) {
      throw error
    }
  })
})
