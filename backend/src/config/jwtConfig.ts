const jwtSecret = process.env.JWT_SECRET

const exampleSecrets = [
  'your_secret_key',
  'your-secret-key',
  'secret',
  'your_jwt_secret',
  'replace_with_a_secure_random_secret',
  'your_generated_secret',
]

if (
  !jwtSecret ||
  !jwtSecret.trim() ||
  exampleSecrets.includes(jwtSecret.trim().toLowerCase())
) {
  throw new Error('JWT_SECRET must be set to a secure value in backend/.env')
}

const JWT_SECRET: string = jwtSecret

export default JWT_SECRET
