import '@testing-library/jest-dom'
import { TextEncoder, TextDecoder } from 'util'

global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder as typeof global.TextDecoder

Object.defineProperty(HTMLElement.prototype, 'innerText', {
  get() {
    return this.textContent || ''
  },
  set(value: string) {
    this.textContent = value
  },
  configurable: true,
})