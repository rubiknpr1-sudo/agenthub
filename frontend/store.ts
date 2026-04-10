import { create } from 'zustand'

interface AuthStore {
  token: string | null
  client: any | null
  role: string
  setAuth: (token: string, client: any, role?: string) => void
  logout: () => void
}

export const useAuthStore = create<AuthStore>((set) => ({
  token: typeof window !== 'undefined' ? localStorage.getItem('token') : null,
  client: null,
  role: typeof window !== 'undefined' ? (localStorage.getItem('role') || 'admin') : 'admin',
  setAuth: (token, client, role) => {
    const userRole = role || client?.role || 'admin'
    localStorage.setItem('token', token)
    localStorage.setItem('role', userRole)
    set({ token, client, role: userRole })
  },
  logout: () => {
    localStorage.removeItem('token')
    localStorage.removeItem('role')
    set({ token: null, client: null, role: 'admin' })
  },
}))
