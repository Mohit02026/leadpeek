import { NavLink, useNavigate } from 'react-router-dom'
import { clearUser, getUser } from '../lib/auth'

export default function Navbar() {
  const navigate = useNavigate()
  const user = getUser()

  function handleLogout() {
    clearUser()
    navigate('/login')
  }

  return (
    <nav className="h-14 bg-white border-b border-slate-100 shadow-sm flex items-center justify-between px-6 sticky top-0 z-10">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#0369A1] rounded-lg flex items-center justify-center shadow-sm">
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
            </svg>
          </div>
          <span className="text-[15px] font-bold text-[#0F172A] tracking-tight">LeadPeek</span>
        </div>

        <div className="flex items-center h-14">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `text-sm px-1 mx-2 h-full flex items-center border-b-2 transition-colors font-medium ${
                isActive
                  ? 'border-[#0369A1] text-[#0F172A]'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`
            }
          >
            Leads
          </NavLink>
          <NavLink
            to="/campaigns"
            className={({ isActive }) =>
              `text-sm px-1 mx-2 h-full flex items-center border-b-2 transition-colors font-medium ${
                isActive
                  ? 'border-[#0369A1] text-[#0F172A]'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`
            }
          >
            Campaigns
          </NavLink>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {user?.role === 'admin' && (
          <span className="text-xs bg-blue-50 text-[#0369A1] font-semibold px-2.5 py-0.5 rounded-full border border-blue-200">
            Admin
          </span>
        )}
        <span className="text-sm text-slate-400">{user?.username}</span>
        <button
          onClick={handleLogout}
          className="text-sm text-slate-500 hover:text-slate-800 transition-colors duration-150 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer"
        >
          Sign out
        </button>
      </div>
    </nav>
  )
}
