import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Login from '../../src/pages/Login'
import { loginUser } from '../../src/services/authService'

jest.mock('../../src/services/authService', () => ({
  loginUser: jest.fn(),
}))

const mockNavigate = jest.fn()

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}))

describe('Login Component', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  const renderLogin = () =>
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

  test('should display login form fields', () => {
    renderLogin()

    expect(screen.getByLabelText('Email Address')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument()
  })

  test('should call loginUser with entered credentials', async () => {
    ;(loginUser as jest.Mock).mockResolvedValue({})

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    await waitFor(() => {
      expect(loginUser).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'Password123',
      })
    })
  })

  test('should navigate to dashboard after successful login', async () => {
    ;(loginUser as jest.Mock).mockResolvedValue({})

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard', {
        replace: true,
      })
    })
  })

  test('should display error when login fails', async () => {
    ;(loginUser as jest.Mock).mockRejectedValue(
      new Error('Invalid credentials'),
    )

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'WrongPassword' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument()
  })

  test('should clear error when user changes input', async () => {
    ;(loginUser as jest.Mock).mockRejectedValue(
      new Error('Invalid credentials'),
    )

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'WrongPassword' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'new@example.com' },
    })

    expect(screen.queryByText('Invalid credentials')).not.toBeInTheDocument()
  })

  test('should show and hide password', () => {
    renderLogin()

    const passwordInput = screen.getByLabelText('Password')

    expect(passwordInput).toHaveAttribute('type', 'password')

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))

    expect(passwordInput).toHaveAttribute('type', 'text')

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))

    expect(passwordInput).toHaveAttribute('type', 'password')
  })

  test('should disable login button while request is pending', async () => {
    let resolveLogin: (value: unknown) => void = () => {}

    ;(loginUser as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve
        }),
    )

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    expect(
      await screen.findByRole('button', { name: 'Logging in...' }),
    ).toBeDisabled()

    resolveLogin({})

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalled()
    })
  })
})
