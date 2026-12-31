import { describe, it, beforeEach, afterEach } from 'mocha'
import { expect } from 'chai'
import sinon from 'sinon'
import proxyquire from 'proxyquire'

describe('Note Controller', () => {
  let noteService: any
  let logger: any

  let createNoteStub: sinon.SinonStub
  let getNotesStub: sinon.SinonStub
  let getTrashNotesStub: sinon.SinonStub
  let updateNoteStub: sinon.SinonStub
  let toggleFavouriteStub: sinon.SinonStub
  let togglePinStub: sinon.SinonStub
  let deleteNoteStub: sinon.SinonStub
  let restoreNoteStub: sinon.SinonStub
  let permanentlyDeleteNoteStub: sinon.SinonStub

  let infoStub: sinon.SinonStub
  let errorStub: sinon.SinonStub

  let controller: any

  const createResponse = () => {
    const res: any = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code
        return this
      },
      json(data: any) {
        this.response = data
        return this
      },
    }

    return res
  }

  const createRequest = (
    body: any = {},
    params: any = { id: '1' },
    query: any = {},
  ) => ({
    body,
    params,
    query,
    userId: 1,
  })

  const note = {
    title: ' Test Note ',
    content: 'This is a test note',
    tag: ' Study ',
    color: ' blue ',
    paperStyle: ' Plain ',
  }

  beforeEach(() => {
    createNoteStub = sinon.stub()
    getNotesStub = sinon.stub()
    getTrashNotesStub = sinon.stub()
    updateNoteStub = sinon.stub()
    toggleFavouriteStub = sinon.stub()
    togglePinStub = sinon.stub()
    deleteNoteStub = sinon.stub()
    restoreNoteStub = sinon.stub()
    permanentlyDeleteNoteStub = sinon.stub()

    infoStub = sinon.stub()
    errorStub = sinon.stub()

    noteService = {
      createNote: createNoteStub,
      getNotes: getNotesStub,
      getTrashNotes: getTrashNotesStub,
      updateNote: updateNoteStub,
      toggleFavourite: toggleFavouriteStub,
      togglePin: togglePinStub,
      deleteNote: deleteNoteStub,
      restoreNote: restoreNoteStub,
      permanentlyDeleteNote: permanentlyDeleteNoteStub,
    }

    logger = {
      info: infoStub,
      error: errorStub,
    }

    controller = proxyquire('../src/controllers/noteController', {
      '../services/noteService': noteService,
      '../config/logger': {
        default: logger,
      },
    })
  })

  afterEach(() => {
    sinon.restore()
  })

  describe('createNote', () => {
    it('should create a note successfully', async () => {
      try {
        createNoteStub.resolves(10)

        const req = createRequest(note)
        const res = createResponse()

        await controller.createNote(req, res)

        expect(res.statusCode).to.equal(201)
        expect(res.response.noteId).to.equal(10)
        expect(createNoteStub.firstCall.args).to.deep.equal([
          1,
          {
            title: 'Test Note',
            content: 'This is a test note',
            tag: 'Study',
            color: 'blue',
            paperStyle: 'Plain',
          },
        ])
      } catch (error) {
        throw error
      }
    })

    it('should reject invalid note details', async () => {
      try {
        const req = createRequest({
          ...note,
          title: '',
        })
        const res = createResponse()

        await controller.createNote(req, res)

        expect(res.statusCode).to.equal(400)
        expect(res.response.message).to.equal(
          'Please provide valid note details.',
        )
        expect(createNoteStub.called).to.equal(false)
      } catch (error) {
        throw error
      }
    })
  })

  describe('getNotes', () => {
    it('should return active notes', async () => {
      try {
        const notes = [{ id: 1, title: 'Test Note' }]
        getNotesStub.resolves(notes)

        const req = createRequest({}, {}, { page: '1' })
        const res = createResponse()

        await controller.getNotes(req, res)

        expect(res.statusCode).to.equal(200)
        expect(res.response).to.deep.equal(notes)
        expect(getNotesStub.calledWith(1, 1)).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject an invalid page number', async () => {
      try {
        const req = createRequest({}, {}, { page: '0' })
        const res = createResponse()

        await controller.getNotes(req, res)

        expect(res.statusCode).to.equal(400)
        expect(res.response.message).to.equal('Invalid page number.')
      } catch (error) {
        throw error
      }
    })
  })

  describe('getTrashNotes', () => {
    it('should return trashed notes', async () => {
      try {
        const notes = [{ id: 2, title: 'Trashed Note' }]
        getTrashNotesStub.resolves(notes)

        const req = createRequest({}, {}, { page: '1' })
        const res = createResponse()

        await controller.getTrashNotes(req, res)

        expect(res.statusCode).to.equal(200)
        expect(res.response).to.deep.equal(notes)
        expect(getTrashNotesStub.calledWith(1, 1)).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject an invalid page number', async () => {
      try {
        const req = createRequest({}, {}, { page: '-1' })
        const res = createResponse()

        await controller.getTrashNotes(req, res)

        expect(res.statusCode).to.equal(400)
        expect(res.response.message).to.equal('Invalid page number.')
      } catch (error) {
        throw error
      }
    })
  })

  describe('updateNote', () => {
    it('should update a note successfully', async () => {
      try {
        updateNoteStub.resolves({
          affectedRows: 1,
          noteFound: true,
        })

        const req = createRequest({
          ...note,
          version: 1,
        })
        const res = createResponse()

        await controller.updateNote(req, res)

        expect(res.statusCode).to.equal(200)
        expect(res.response.message).to.equal(
          'Note updated successfully.',
        )
        expect(updateNoteStub.firstCall.args[0]).to.equal(1)
        expect(updateNoteStub.firstCall.args[1]).to.equal(1)
        expect(updateNoteStub.firstCall.args[3]).to.equal(1)
      } catch (error) {
        throw error
      }
    })

    it('should reject an invalid note ID', async () => {
      try {
        const req = createRequest(
          { ...note, version: 1 },
          { id: 'abc' },
        )
        const res = createResponse()

        await controller.updateNote(req, res)

        expect(res.statusCode).to.equal(400)
        expect(res.response.message).to.equal('Invalid note ID.')
      } catch (error) {
        throw error
      }
    })

    it('should return 409 when the note version conflicts', async () => {
      try {
        updateNoteStub.resolves({
          affectedRows: 0,
          noteFound: true,
        })

        const req = createRequest({
          ...note,
          version: 1,
        })
        const res = createResponse()

        await controller.updateNote(req, res)

        expect(res.statusCode).to.equal(409)
      } catch (error) {
        throw error
      }
    })
  })

  describe('toggleFavourite', () => {
    it('should update favourite successfully', async () => {
      try {
        toggleFavouriteStub.resolves({
          affectedRows: 1,
          noteFound: true,
        })

        const req = createRequest({
          favourite: true,
          version: 1,
        })
        const res = createResponse()

        await controller.toggleFavourite(req, res)

        expect(res.statusCode).to.equal(200)
        expect(res.response.message).to.equal(
          'Favourite updated successfully.',
        )
        expect(toggleFavouriteStub.calledWith(1, 1, true, 1)).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject an invalid favourite value', async () => {
      try {
        const req = createRequest({
          favourite: 'true',
          version: 1,
        })
        const res = createResponse()

        await controller.toggleFavourite(req, res)

        expect(res.statusCode).to.equal(400)
      } catch (error) {
        throw error
      }
    })
  })

  describe('togglePin', () => {
    it('should update pin successfully', async () => {
      try {
        togglePinStub.resolves({
          affectedRows: 1,
          noteFound: true,
        })

        const req = createRequest({
          pinned: true,
          version: 1,
        })
        const res = createResponse()

        await controller.togglePin(req, res)

        expect(res.statusCode).to.equal(200)
        expect(res.response.message).to.equal(
          'Pin updated successfully.',
        )
        expect(togglePinStub.calledWith(1, 1, true, 1)).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject an invalid pin value', async () => {
      try {
        const req = createRequest({
          pinned: 'true',
          version: 1,
        })
        const res = createResponse()

        await controller.togglePin(req, res)

        expect(res.statusCode).to.equal(400)
      } catch (error) {
        throw error
      }
    })
  })

  describe('deleteNote', () => {
    it('should move a note to trash successfully', async () => {
      try {
        deleteNoteStub.resolves({
          affectedRows: 1,
          noteFound: true,
          trashToken: 'test-token',
        })

        const req = createRequest({ version: 1 })
        const res = createResponse()

        await controller.deleteNote(req, res)

        expect(res.statusCode).to.equal(200)
        expect(res.response.trashToken).to.equal('test-token')
        expect(deleteNoteStub.calledWith(1, 1, 1)).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject an invalid note version', async () => {
      try {
        const req = createRequest({ version: 0 })
        const res = createResponse()

        await controller.deleteNote(req, res)

        expect(res.statusCode).to.equal(400)
        expect(res.response.message).to.equal('Invalid note version.')
      } catch (error) {
        throw error
      }
    })
  })

  describe('restoreNote', () => {
    it('should restore a note successfully', async () => {
      try {
        restoreNoteStub.resolves(1)

        const req = createRequest({
          trashToken: 'test-token',
        })
        const res = createResponse()

        await controller.restoreNote(req, res)

        expect(res.statusCode).to.equal(200)
        expect(restoreNoteStub.calledWith(1, 1, 'test-token')).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should reject an empty trash token', async () => {
      try {
        const req = createRequest({
          trashToken: ' ',
        })
        const res = createResponse()

        await controller.restoreNote(req, res)

        expect(res.statusCode).to.equal(400)
        expect(res.response.message).to.equal('Invalid trash token.')
      } catch (error) {
        throw error
      }
    })
  })

  describe('permanentlyDeleteNote', () => {
    it('should permanently delete a note successfully', async () => {
      try {
        permanentlyDeleteNoteStub.resolves(1)

        const req = createRequest({
          trashToken: 'test-token',
        })
        const res = createResponse()

        await controller.permanentlyDeleteNote(req, res)

        expect(res.statusCode).to.equal(200)
        expect(permanentlyDeleteNoteStub.calledWith(
          1,
          1,
          'test-token',
        )).to.equal(true)
      } catch (error) {
        throw error
      }
    })

    it('should return 404 when the note is not in trash', async () => {
      try {
        permanentlyDeleteNoteStub.resolves(0)

        const req = createRequest({
          trashToken: 'test-token',
        })
        const res = createResponse()

        await controller.permanentlyDeleteNote(req, res)

        expect(res.statusCode).to.equal(404)
        expect(res.response.message).to.equal(
          'Note not found in trash.',
        )
      } catch (error) {
        throw error
      }
    })
  })

  describe('error handling', () => {
    it('should return 503 when the database pool is busy', async () => {
      try {
        const error: any = new Error('Pool is busy')
        error.code = 'POOL_ENQUEUELIMIT'

        getNotesStub.rejects(error)

        const req = createRequest()
        const res = createResponse()

        await controller.getNotes(req, res)

        expect(res.statusCode).to.equal(503)
        expect(res.response.message).to.equal(
          'Notes service is busy. Please try again shortly.',
        )
      } catch (error) {
        throw error
      }
    })

    it('should return 500 when an unexpected error occurs', async () => {
      try {
        getNotesStub.rejects(new Error('Unexpected error'))

        const req = createRequest()
        const res = createResponse()

        await controller.getNotes(req, res)

        expect(res.statusCode).to.equal(500)
        expect(res.response.message).to.equal(
          'Something went wrong. Please try again.',
        )
      } catch (error) {
        throw error
      }
    })
  })
})
