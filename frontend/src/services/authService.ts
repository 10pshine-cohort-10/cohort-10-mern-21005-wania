type SignupData = {
  name: string
  email: string
  password: string
}

type LoginData = {
  email: string
  password: string
}

type ChangePasswordData = {
  currentPassword: string
  newPassword: string
}

export type User = {
  id: number
  name: string
  email: string
}

type AuthResponse = {
  message?: string
  token?: string
  user?: User
}

type ApiErrorResponse = {
  message?: string
}

const getAuthHeaders = (): Record<string, string> => {
  const token = sessionStorage.getItem('token')

  if (!token) {
    return {}
  }

  return {
    Authorization: `Bearer ${token}`,
  }
}

const handleResponse = async (response: Response) => {
  const data: AuthResponse & ApiErrorResponse =
    await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data.message || 'Something went wrong')
  }

  return data
}

export const signupUser = async (
  userData: SignupData,
): Promise<AuthResponse> => {
  const response = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(userData),
  })

  return handleResponse(response)
}

export const loginUser = async (
  userData: LoginData,
): Promise<AuthResponse> => {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(userData),
  })

  const data = await handleResponse(response)

  if (
    typeof data.token !== 'string' ||
    !data.token ||
    typeof data.user?.id !== 'number' ||
    typeof data.user?.name !== 'string' ||
    typeof data.user?.email !== 'string'
  ) {
    throw new Error('Invalid login response from server')
  }

  sessionStorage.setItem('token', data.token)

  return data
}

export const getCurrentUser = async (): Promise<User> => {
  const response = await fetch('/api/auth/me', {
    headers: getAuthHeaders(),
  })

  if (response.status === 401) {
    sessionStorage.removeItem('token')
  }

  const data = await handleResponse(response)

  if (!data.user) {
    throw new Error('Unable to fetch user details')
  }

  return data.user
}

export const logoutUser = async (): Promise<void> => {
  sessionStorage.removeItem('token')
}

export const changePassword = async (
  passwordData: ChangePasswordData,
): Promise<AuthResponse> => {
  const response = await fetch('/api/auth/change-password', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(passwordData),
  })

  const data = await handleResponse(response)

  if (typeof data.token !== 'string' || !data.token) {
    throw new Error('Invalid password change response from server')
  }

  sessionStorage.setItem('token', data.token)

  return data
}
