const jwtSecret = process.env.JWT_SECRET

if (
  !jwtSecret ||
  !jwtSecret.trim() ||
  Buffer.byteLength(jwtSecret, 'utf8') < 32
) {
  throw new Error(
    'JWT_SECRET must be set and contain at least 32 bytes.',
  )
}

if (
  ['your_secret_key', 'secret', 'change_me', 'changeme'].includes(
    jwtSecret.toLowerCase(),
  )
) {
  throw new Error('JWT_SECRET must not use a placeholder value.')
}

const JWT_SECRET: string = jwtSecret

export default JWT_SECRET
