import { serviceImage } from '../api'
import { StatusBadge } from './ui'

export function ServiceImage({ service, className = 'h-36' }) {
  const src = serviceImage(service.image)
  if (src) return <img src={src} alt={`${service.name}`} loading="lazy" className={`w-full object-cover ${className}`} />
  return (
    <div className={`flex w-full items-center justify-center bg-gradient-to-br from-brand-700 to-navy-800 text-5xl font-extrabold text-white/80 ${className}`} aria-hidden="true">
      {service.code}
    </div>
  )
}

export default function ServiceCard({ service, inQueue, onJoin, onView, joining }) {
  const unavailable = service.status !== 'open'
  return (
    <article className="glass flex flex-col overflow-hidden">
      <div className="relative">
        <ServiceImage service={service} />
        <div className="absolute right-3 top-3 rounded-full bg-navy-950/80 backdrop-blur-md"><StatusBadge status={service.status} /></div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-lg font-bold">{service.name}</h3>
        {service.location && <p className="muted text-xs">{service.location}</p>}
        {service.description && <p className="muted mt-2 line-clamp-2 text-sm">{service.description}</p>}
        <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-navy-950/40 p-3 text-center">
          <div><dt className="muted text-[11px]">Waiting</dt><dd className="text-lg font-extrabold">{service.waiting}</dd></div>
          <div><dt className="muted text-[11px]">Est. wait</dt><dd className="text-lg font-extrabold">{service.est_wait_minutes}<span className="text-xs font-semibold"> min</span></dd></div>
          <div><dt className="muted text-[11px]">Now serving</dt><dd className="text-lg font-extrabold">{service.now_serving || '-'}</dd></div>
        </dl>
        <div className="mt-4 flex-1" />
        {onJoin &&
          (inQueue ? (
            <button className="btn-ghost w-full" onClick={onView}>You're in this queue - view token</button>
          ) : (
            <button className="btn-primary w-full" onClick={() => onJoin(service)} disabled={unavailable || joining}>
              {joining ? 'Joining...' : service.status === 'paused' ? 'Queue paused' : service.status === 'closed' ? 'Currently closed' : 'Join queue'}
            </button>
          ))}
      </div>
    </article>
  )
}
