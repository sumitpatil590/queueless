// Small dependency-free charts (plain divs / SVG) so the bundle stays light.

export function DailyBars({ data }) {
  const max = Math.max(1, ...data.map((d) => d.served + d.abandoned))
  const dense = data.length > 14
  return (
    <div>
      <div className="flex h-44 gap-1 sm:gap-1.5" role="img" aria-label="Visits per day, served and abandoned">
        {data.map((d) => (
          <div key={d.date} className="flex min-w-0 flex-1 flex-col" title={`${d.label}: ${d.served} served, ${d.abandoned} left or skipped`}>
            {!dense && <span className="text-center text-[10px] font-semibold">{d.served || ''}</span>}
            <div className="flex min-h-0 flex-1 items-end">
              <div className="flex w-full flex-col justify-end overflow-hidden rounded-t" style={{ height: `${Math.max(2, ((d.served + d.abandoned) / max) * 100)}%` }}>
                <div className="bg-amber-400/80" style={{ flex: d.abandoned }} />
                <div className="bg-brand-500" style={{ flex: d.served }} />
              </div>
            </div>
            <span className="muted truncate text-center text-[10px]">{dense ? '' : d.label}</span>
          </div>
        ))}
      </div>
      {dense && <div className="muted mt-1 flex justify-between text-[10px]"><span>{data[0].label}</span><span>{data[data.length - 1].label}</span></div>}
      <div className="muted mt-3 flex gap-4 text-xs"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-brand-500" />Served</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-400/80" />Left / skipped</span></div>
    </div>
  )
}

export function HourlyBars({ data }) {
  const max = Math.max(1, ...data.map((d) => d.visits))
  const peak = data.reduce((a, b) => (b.visits > a.visits ? b : a), data[0])
  return (
    <div>
      <div className="flex h-44 gap-0.5 sm:gap-1" role="img" aria-label="Visits by hour of day">
        {data.map((d) => (
          <div key={d.hour} className="flex min-w-0 flex-1 flex-col" title={`${d.label}: ${d.visits} visits, avg wait ${d.avg_wait} min`}>
            <div className="flex min-h-0 flex-1 items-end">
              <div className={`w-full rounded-t ${d.hour === peak.hour && d.visits > 0 ? 'bg-emerald-400' : 'bg-brand-500/80'}`} style={{ height: `${d.visits ? Math.max(3, (d.visits / max) * 100) : 0}%` }} />
            </div>
            <span className="muted mt-1 h-3 text-center text-[9px]">{d.hour % 3 === 0 ? d.hour : ''}</span>
          </div>
        ))}
      </div>
      <p className="muted mt-2 text-xs">Hour of day (24h). {peak.visits > 0 ? <>Busiest: <span className="font-semibold text-emerald-300">{peak.label}</span> with {peak.visits} visits.</> : 'No visits yet.'}</p>
    </div>
  )
}

export function LineChart({ data, valueKey = 'avg_wait', unit = 'min' }) {
  const values = data.map((d) => d[valueKey])
  const max = Math.max(1, ...values)
  const n = data.length
  const points = data.map((d, i) => `${n === 1 ? 50 : (i / (n - 1)) * 100},${38 - (d[valueKey] / max) * 34}`).join(' ')
  return (
    <div>
      <div className="relative">
        <span className="muted absolute left-0 top-0 text-[10px]">{max} {unit}</span>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label="Average wait per day">
          <line x1="0" y1="38" x2="100" y2="38" stroke="rgba(255,255,255,0.2)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <polyline points={points} fill="none" stroke="#5aa0ff" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="muted mt-1 flex justify-between text-[10px]"><span>{data[0]?.label}</span><span>{data[n - 1]?.label}</span></div>
    </div>
  )
}
