import { useEffect, useRef, useState } from 'react'

// ONE global video, mounted once at the app root (never inside a page), so route changes never restart it.
// Replace/keep the local copy at public/assets/queueless-background.mp4 as an offline backup source.
const REMOTE = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260815_034306_165449ef-7d2e-4e81-850f-1939c5cb442d.mp4'
const LOCAL = '/assets/queueless-background.mp4'

export default function VideoBackground() {
  const ref = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = true // React doesn't always set the muted attribute; autoplay needs it
    v.play().catch(() => {})
  }, [])

  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 overflow-hidden bg-gradient-to-br from-navy-950 via-navy-800 to-brand-700">
      {!failed && (
        <video
          ref={ref}
          className="h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onError={() => setFailed(true)}
        >
          <source src={REMOTE} type="video/mp4" />
          <source src={LOCAL} type="video/mp4" onError={() => setFailed(true)} />
        </video>
      )}
      {/* dark overlay keeps text readable without hiding the video */}
      <div className="absolute inset-0 bg-navy-950/55" />
      <div className="absolute inset-0 bg-gradient-to-b from-navy-950/40 via-transparent to-navy-950/60" />
    </div>
  )
}
