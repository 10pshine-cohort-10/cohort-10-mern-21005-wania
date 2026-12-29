import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Signup from '../../src/pages/Signup'
import { signupUser } from '../../src/services/authService'

jest.mock('../../src/services/authService', () => ({
  signupUser: jest.fn(),
}))

const mockNavigate = jest.fn()

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}))

describe('Signup Component', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  const renderSignup = () =>
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>,
    )

  const fillSignupForm = (
    password = 'Password123',
    confirmPassword = 'Password123',
  ) => {
    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Test User' },
    })

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: password },
    })

    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: confirmPassword },
    })
  }

  test('should display signup form fields', () => {
    renderSignup()

    expect(screen.getByLabelText('Full Name')).toBeInTheDocument()
    expect(screen.getByLabelText('Email Address')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByLabelText('Confirm Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Signup' })).toBeInTheDocument()
  })

  test('should show error for password shorter than 8 characters', () => {
    renderSignup()

    fillSignupForm('Pass123', 'Pass123')

    fireEvent.click(screen.getByRole('button', { name: 'Signup' }))

    expect(
      screen.getByText('Password must be at least 8 characters long'),
    ).toBeInTheDocument()

    expect(signupUser).not.toHaveBeenCalled()
  })

  test('should show error when passwords do not match', () => {
    renderSignup()

    fillSignupForm('Password123', 'Different123')

    fireEvent.click(screen.getByRole('button', { name: 'Signup' }))

    expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

    expect(signupUser).not.toHaveBeenCalled()
  })

  test('should call signupUser with correct details', async () => {
    ;(signupUser as jest.Mock).mockResolvedValue({
      message: 'User registered successfully',
    })

    renderSignup()
    fillSignupForm()

    fireEvent.click(screen.getByRole('button', { name: 'Signup' }))

    await waitFor(() => {
      expect(signupUser).toHaveBeenCalledWith({
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
      })
    })
  })

  test('should navigate to login after successful signup', async () => {
    ;(signupUser as jest.Mock).mockResolvedValue({
      message: 'User registered successfully',
    })

    renderSignup()
    fillSignupForm()

    fireEvent.click(screen.getByRole('button', { name: 'Signup' }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/login')
    })
  })

  test('should display error when signup fails', async () => {
    ;(signupUser as jest.Mock).mockRejectedValue(
      new Error('Email already exists'),
    )

    renderSignup()
    fillSignupForm()

    fireEvent.click(screen.getByRole('button', { name: 'Signup' }))

    expect(await screen.findByText('Email already exists')).toBeInTheDocument()
  })

  test('should show and hide password', () => {
    renderSignup()

    const passwordInput = screen.getByLabelText('Password')
    const showPasswordButtons = screen.getAllByRole('button', {
      name: 'Show password',
    })

    expect(passwordInput).toHaveAttribute('type', 'password')

    fireEvent.click(showPasswordButtons[0])

    expect(passwordInput).toHaveAttribute('type', 'text')

    fireEvent.click(
      screen.getByRole('button', { name: 'Hide password' }),
    )

    expect(passwordInput).toHaveAttribute('type', 'password')
  })

  test('should show and hide confirm password', () => {
    renderSignup()

    const confirmPasswordInput = screen.getByLabelText('Confirm Password')
    const showPasswordButtons = screen.getAllByRole('button', {
      name: 'Show password',
    })

    expect(confirmPasswordInput).toHaveAttribute('type', 'password')

    fireEvent.click(showPasswordButtons[1])

    expect(confirmPasswordInput).toHaveAttribute('type', 'text')

    fireEvent.click(
      screen.getByRole('button', { name: 'Hide password' }),
    )

    expect(confirmPasswordInput).toHaveAttribute('type', 'password')
  })

  test('should disable signup button while request is pending', async () => {
    let resolveSignup: (value: unknown) => void = () => {}

    ;(signupUser as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSignup = resolve
        }),
    )

    renderSignup()
    fillSignupForm()

    fireEvent.click(screen.getByRole('button', { name: 'Signup' }))

    expect(
      await screen.findByRole('button', { name: 'Creating account...' }),
    ).toBeDisabled()

    resolveSignup({ message: 'User registered successfully' })

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/login')
    })
  })
})
