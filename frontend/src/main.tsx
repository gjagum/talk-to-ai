import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import App from './App'
import { AuthProvider } from './lib/auth'
import ProtectedRoute from './components/ProtectedRoute'
import HomePage from './pages/HomePage'
import BookingsPage from './pages/BookingsPage'
import DriveThruPage from './pages/DriveThruPage'
import LoginPage from './pages/LoginPage'
import ManagementPage from './pages/ManagementPage'
import './index.css'

/**
 * Route map.
 *
 *   /login           → LoginPage      (public; standalone, no app shell)
 *   /                → HomePage       (auth)
 *   /bookings        → BookingsPage   (auth)
 *   /drive-thru      → DriveThruPage  (auth)
 *   /management      → ManagementPage (auth + agent:read)
 *
 * The whole app sits behind sign-in: `<App />` is wrapped in
 * <ProtectedRoute>, which redirects logged-out users to /login with
 * `state.from` so LoginPage can bounce them back after sign-in. /login is a
 * top-level public route (rendered outside <App>) so it's reachable without
 * the nav shell. /management adds a second gate for the agent:read
 * permission. Unknown paths fall back to /.
 */
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public: standalone login rendered without the <App> shell. */}
          <Route path="/login" element={<LoginPage />} />

          {/*
           * Everything else is auth-gated: ProtectedRoute wraps the layout
           * shell, so an unauthenticated visitor is redirected to /login
           * before any page (or the nav) renders.
           */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <App />
              </ProtectedRoute>
            }
          >
            <Route index element={<HomePage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="drive-thru" element={<DriveThruPage />} />
            <Route
              path="management"
              element={
                <ProtectedRoute permission="agent:read">
                  <ManagementPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>,
)
