import {
  signupUser,
  loginUser,
  getCurrentUser,
  logoutUser,
} from '../../src/services/authService'

describe('Auth Service', () => {
  let fetchMock: jest.Mock

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock = jest.fn()
    global.fetch = fetchMock
  })

  test('should send signup request', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        message: 'User registered successfully',
      }),
    })

    await signupUser({
      name: 'Test User',
      email: 'test@example.com',
      password: 'Password123',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/signup',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Test User',
          email: 'test@example.com',
          password: 'Password123',
        }),
      },
    )
  })

  test('should login user and store token', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        token: 'test-token',
        user: {
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        },
      }),
    })

    await loginUser({
      email: 'test@example.com',
      password: 'Password123',
    })

    expect(sessionStorage.getItem('token')).toBe('test-token')
  })

  test('should send login request with correct data', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        token: 'test-token',
        user: {
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        },
      }),
    })

    await loginUser({
      email: 'test@example.com',
      password: 'Password123',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Password123',
        }),
      },
    )
  })

  test('should reject an invalid login response', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Login successful',
      }),
    })

    await expect(
      loginUser({
        email: 'test@example.com',
        password: 'Password123',
      }),
    ).rejects.toThrow('Invalid login response from server')
  })

  test('should get current user with authorization token', async () => {
    sessionStorage.setItem('token', 'test-token')

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: {
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
        },
      }),
    })

    const user = await getCurrentUser()

    expect(user).toEqual({
      id: 1,
      name: 'Test User',
      email: 'test@example.com',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      {
        headers: {
          Authorization: 'Bearer test-token',
        },
      },
    )
  })

  test('should remove token when current user request returns 401', async () => {
    sessionStorage.setItem('token', 'invalid-token')

    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        message: 'Unauthorized',
      }),
    })

    await expect(getCurrentUser()).rejects.toThrow('Unauthorized')

    expect(sessionStorage.getItem('token')).toBeNull()
  })

  test('should remove token when user logs out', async () => {
    sessionStorage.setItem('token', 'test-token')

    await logoutUser()

    expect(sessionStorage.getItem('token')).toBeNull()
  })

  test('should show server error message', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        message: 'Email already exists',
      }),
    })

    await expect(
      signupUser({
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
      }),
    ).rejects.toThrow('Email already exists')
  })
})
