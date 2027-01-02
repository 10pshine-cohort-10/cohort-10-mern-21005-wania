import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AuthLayout from './components/AuthLayout'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Dashboard from './pages/Dashboard'
import CreateNote from './pages/CreateNote'
import { getCurrentUser } from './services/authService'
import './App.css'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(() =>
    sessionStorage.getItem('token') ? null : false
  )
  const [hasError, setHasError] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    const handleUnauthorized = () => {
      setHasError(false)
      setIsAuthenticated(false)
    }

    window.addEventListener('auth:unauthorized', handleUnauthorized)

    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized)
    }
  }, [])

  useEffect(() => {
    let isActive = true
    const token = sessionStorage.getItem('token')

    if (!token) {
      return () => {
        isActive = false
      }
    }

    getCurrentUser()
      .then(() => {
        if (isActive) setIsAuthenticated(true)
      })
      .catch(() => {
        if (isActive) {
          if (sessionStorage.getItem('token')) {
            setHasError(true)
          } else {
            setIsAuthenticated(false)
          }
        }
      })

    return () => {
      isActive = false
    }
  }, [retryCount])

  if (hasError) {
    return (
      <div>
        <p>Unable to verify your session. Please check your connection and try again.</p>
        <button
          onClick={() => {
            setHasError(false)
            setIsAuthenticated(null)
            setRetryCount((count) => count + 1)
          }}
        >
          Retry
        </button>
      </div>
    )
  }

  if (isAuthenticated === null) {
    return <div>Checking session...</div>
  }

  return isAuthenticated ? children : <Navigate to="/login" replace />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
        </Route>

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/create-note"
          element={
            <ProtectedRoute>
              <CreateNote />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

export default App