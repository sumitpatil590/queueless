export function Logo({ className = 'h-8 w-8' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#1d63d6" />
      <path d="M32 14a18 18 0 1 0 11 32.2l7 7 4-4-7-7A18 18 0 0 0 32 14Zm0 7a11 11 0 1 1 0 22 11 11 0 0 1 0-22Z" fill="#fff" />
    </svg>
  )
}
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
export const BellIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>)
export const MenuIcon = (p) => (<svg viewBox="0 0 24 24" className="h-6 w-6" {...base} {...p}><path d="M4 6h16M4 12h16M4 18h16" /></svg>)
export const CloseIcon = (p) => (<svg viewBox="0 0 24 24" className="h-6 w-6" {...base} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>)
export const LogoutIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>)
export const HomeIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><path d="M3 11l9-8 9 8M5 10v10h14V10" /></svg>)
export const GridIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>)
export const TicketIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z" /><path d="M13 6v12" strokeDasharray="2 3" /></svg>)
export const ClockIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>)
export const UserIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>)
export const ShieldIcon = (p) => (<svg viewBox="0 0 24 24" className="h-5 w-5" {...base} {...p}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></svg>)
export const CheckInIcon = (p) => (<svg viewBox="0 0 24 24" className="h-7 w-7" {...base} {...p}><rect x="6" y="2" width="12" height="20" rx="2" /><path d="m9.5 12 2 2 3.5-4" /></svg>)
export const LiveIcon = (p) => (<svg viewBox="0 0 24 24" className="h-7 w-7" {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16" /></svg>)
export const ChartIcon = (p) => (<svg viewBox="0 0 24 24" className="h-7 w-7" {...base} {...p}><path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" /></svg>)
export const PlugIcon = (p) => (<svg viewBox="0 0 24 24" className="h-7 w-7" {...base} {...p}><path d="M9 2v6M15 2v6M7 8h10v4a5 5 0 0 1-10 0zM12 17v5" /></svg>)
