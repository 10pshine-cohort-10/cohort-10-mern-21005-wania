const jwtSecret = process.env.JWT_SECRET
const trimmedJwtSecret = jwtSecret?.trim()

if (
  !jwtSecret ||
  !trimmedJwtSecret ||
  Buffer.byteLength(trimmedJwtSecret, 'utf8') < 32
) {
  throw new Error(
    'JWT_SECRET must be set and contain at least 32 bytes.',
  )
}

if (
  ['your_secret_key', 'secret', 'change_me', 'changeme'].includes(
    trimmedJwtSecret.toLowerCase(),
  )
) {
  throw new Error('JWT_SECRET must not use a placeholder value.')
}

const JWT_SECRET: string = jwtSecret

export default JWT_SECRET
