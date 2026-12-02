import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchSchedule, type Talk } from './api'
import { ChatPanel } from './ChatPanel'
import { SchedulePanel } from './SchedulePanel'

export default function App() {
  const [talks, setTalks] = useState<Talk[]>([])
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<'chat' | 'schedule'>('chat')
  const known = useRef<Set<string> | null>(null)

  // Reload after every reply so talks the concierge adds appear right away.
  const refresh = useCallback(async () => {
    try {
      const next = await fetchSchedule()
      // Highlight talks added since the last load (not the ones already there on page load).
      const before = known.current
      setNewIds(before ? new Set(next.filter((t) => !before.has(t._id)).map((t) => t._id)) : new Set())
      known.current = new Set(next.map((t) => t._id))
      setTalks(next)
      setError(null)
    } catch {
      setError("Your schedule didn't load. It will try again after your next message.")
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <div className="app" data-view={view}>
      <header className="masthead">
        <p className="wordmark">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 3v26" />
            <circle cx="16" cy="11" r="5" />
            <circle cx="16" cy="23" r="2.5" className="filled" />
          </svg>
          Conference Concierge
        </p>
        <p className="dates">Thursday and Friday</p>
      </header>

      <nav className="switcher" aria-label="Views">
        <button type="button" aria-pressed={view === 'chat'} onClick={() => setView('chat')}>
          Chat
        </button>
        <button type="button" aria-pressed={view === 'schedule'} onClick={() => setView('schedule')}>
          My schedule{talks.length > 0 && <span className="badge">{talks.length}</span>}
        </button>
      </nav>

      <main className="panels">
        <ChatPanel onReply={refresh} />
        <SchedulePanel talks={talks} newIds={newIds} error={error} />
      </main>
    </div>
  )
}
