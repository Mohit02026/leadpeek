import { NavLink, useNavigate } from 'react-router-dom'
import { clearUser, getUser } from '../lib/auth'

export default function Sidebar() {
  const navigate = useNavigate()
  const user = getUser()

  function handleLogout() {
    clearUser()
    navigate('/login')
  }

  const initial = user?.username?.[0]?.toUpperCase() ?? '?'

  return (
    <aside className="w-[220px] flex-shrink-0 flex flex-col h-full bg-[#0D1117] border-r border-white/[0.05]">

      {/* Logo */}
      <div className="px-5 h-14 flex items-center border-b border-white/[0.05]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#0369A1] rounded-lg flex items-center justify-center flex-shrink-0 shadow-lg">
            <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
            </svg>
          </div>
          <span className="text-[15px] font-bold text-white tracking-tight">LeadPeek</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-5">
        <p className="text-[10px] font-semibold text-white/20 uppercase tracking-widest px-2 mb-2">Menu</p>
        <div className="space-y-0.5">
          <NavLink to="/" end className={({ isActive }) =>
            `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${
              isActive
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/75 hover:bg-white/[0.04]'
            }`
          }>
            {({ isActive }) => <>
              <svg className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-sky-400' : 'text-current'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
              </svg>
              Leads
            </>}
          </NavLink>

          <NavLink to="/campaigns" className={({ isActive }) =>
            `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${
              isActive
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/75 hover:bg-white/[0.04]'
            }`
          }>
            {({ isActive }) => <>
              <svg className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-sky-400' : 'text-current'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5" />
              </svg>
              Campaigns
            </>}
          </NavLink>

          <NavLink to="/seo" className={({ isActive }) =>
            `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${
              isActive
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/75 hover:bg-white/[0.04]'
            }`
          }>
            {({ isActive }) => <>
              <svg className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-sky-400' : 'text-current'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
              </svg>
              SEO Reports
            </>}
          </NavLink>

          <NavLink to="/page-runs" className={({ isActive }) =>
            `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${
              isActive
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/75 hover:bg-white/[0.04]'
            }`
          }>
            {({ isActive }) => <>
              <svg className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-sky-400' : 'text-current'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
              Page runs
            </>}
          </NavLink>
        </div>
      </nav>

      {/* User */}
      <div className="px-3 pb-4 border-t border-white/[0.05] pt-4">
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-white/[0.03] transition-colors group">
          <div className="w-7 h-7 rounded-full bg-sky-500/20 flex items-center justify-center flex-shrink-0 ring-1 ring-sky-500/20">
            <span className="text-[11px] font-bold text-sky-400">{initial}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-semibold text-white/75 truncate leading-none mb-0.5">{user?.username}</p>
            <p className="text-[10px] text-white/25 capitalize leading-none">{user?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="text-white/20 hover:text-white/60 cursor-pointer transition-colors opacity-0 group-hover:opacity-100"
            aria-label="Sign out"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  )
}
