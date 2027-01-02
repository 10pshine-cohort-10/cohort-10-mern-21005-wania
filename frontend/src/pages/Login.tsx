import { useState, useRef, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { loginUser } from '../services/authService'

function Login() {
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isPending, setIsPending] = useState(false)
  const isSubmitting = useRef(false)

  const handleInputChange = () => {
    setError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (isSubmitting.current) return

    isSubmitting.current = true
    setIsPending(true)
    setError('')

    const formData = new FormData(event.currentTarget)

    const email = String(formData.get('email') || '')
    const password = String(formData.get('password') || '')

    try {
      await loginUser({ email, password })
      void navigate('/dashboard', { replace: true })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Login failed'

      setError(message)
    } finally {
      isSubmitting.current = false
      setIsPending(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <div className="form-group">
        <input
          type="email"
          id="email"
          name="email"
          placeholder="Email"
          aria-label="Email"
          autoComplete="email"
          onChange={handleInputChange}
          required
        />
      </div>

      <div className="form-group">
        <div className="password-input-wrapper">
          <input
            type={showPassword ? 'text' : 'password'}
            id="password"
            name="password"
            placeholder="Password"
            aria-label="Password"
            onChange={handleInputChange}
            required
          />

          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
      </div>

      {error && <p className="error-message">{error}</p>}

      <button type="submit" className="auth-button" disabled={isPending}>
        {isPending ? 'Logging in...' : 'Login'}
      </button>

      <p className="auth-switch">
        Don't have an account? <Link to="/signup">Sign up</Link>
      </p>
    </form>
  )
}

export default Login
