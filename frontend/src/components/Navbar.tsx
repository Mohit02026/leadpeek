import { useNavigate } from 'react-router-dom'
import { clearUser, getUser } from '../lib/auth'

export default function Navbar() {
  const navigate = useNavigate()
  const user = getUser()

  function handleLogout() {
    clearUser()
    navigate('/login')
  }

  return (
    <nav className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 sticky top-0 z-10">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 bg-blue-600 rounded-md flex items-center justify-center">
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
        </div>
        <span className="text-base font-bold text-slate-900 tracking-tight">LeadPeek</span>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-sm text-slate-400">{user?.username}</span>
        <button
          onClick={handleLogout}
          className="text-sm text-slate-500 hover:text-slate-800 transition-colors"
        >
          Sign out
        </button>
      </div>
    </nav>
  )
}
