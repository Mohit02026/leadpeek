import { UserRole } from '../types'

export interface AuthUser {
  username: string
  role: UserRole
  token: string
}

export function getUser(): AuthUser | null {
  const token = localStorage.getItem('lp_token')
  const raw = localStorage.getItem('lp_user')
  if (!token || !raw) return null
  try {
    return { ...(JSON.parse(raw) as { username: string; role: UserRole }), token }
  } catch {
    return null
  }
}

export function setUser(user: AuthUser): void {
  localStorage.setItem('lp_token', user.token)
  localStorage.setItem('lp_user', JSON.stringify({ username: user.username, role: user.role }))
}

export function clearUser(): void {
  localStorage.removeItem('lp_token')
  localStorage.removeItem('lp_user')
}
