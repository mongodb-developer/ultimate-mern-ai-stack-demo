import type { CSSProperties } from 'react'
import type { Day, Talk, Track } from './api'

const DAYS: Day[] = ['Thursday', 'Friday']
const MORNING = ['09:00', '10:00', '11:00']
const AFTERNOON = ['13:00', '14:00', '15:00']
export const TRACKS: Track[] = ['AI', 'Web', 'Data', 'DevOps', 'Career']

function trackStyle(track: Track): CSSProperties {
  return { '--track': `var(--track-${track.toLowerCase()})` } as CSSProperties
}

/** Each day is a line; each time slot is a stop. Booked stops take their track's color. */
export function SchedulePanel({ talks, newIds, error }: { talks: Talk[]; newIds: Set<string>; error: string | null }) {
  return (
    <section className="schedule" aria-labelledby="schedule-title">
      <header className="schedule-head">
        <h2 id="schedule-title">My schedule</h2>
        <p className="schedule-count">
          {talks.length === 0 ? 'No talks yet' : talks.length === 1 ? '1 talk' : `${talks.length} talks`}
        </p>
      </header>

      {error && <p className="schedule-error">{error}</p>}

      {DAYS.map((day) => {
        const byStart = new Map(talks.filter((t) => t.day === day).map((t) => [t.start, t]))
        // Talks outside the usual slots still appear, in time order.
        const extra = talks.filter((t) => t.day === day && ![...MORNING, ...AFTERNOON].includes(t.start))
        const stop = (time: string) => <Stop key={time} time={time} talk={byStart.get(time)} isNew={newIds} />
        return (
          <div className="day" key={day}>
            <h3>{day}</h3>
            <ol className="line">
              {MORNING.map(stop)}
              <li className="stop stop-break">
                <time>12:00</time>
                <span className="marker" aria-hidden="true" />
                <span className="stop-body">Lunch</span>
              </li>
              {AFTERNOON.map(stop)}
              {extra.map((t) => (
                <Stop key={t._id} time={t.start} talk={t} isNew={newIds} />
              ))}
            </ol>
          </div>
        )
      })}

      <ul className="legend" aria-label="Track colors">
        {TRACKS.map((track) => (
          <li key={track} style={trackStyle(track)}>
            {track}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Stop({ time, talk, isNew }: { time: string; talk?: Talk; isNew: Set<string> }) {
  if (!talk) {
    return (
      <li className="stop stop-free">
        <time>{time}</time>
        <span className="marker" aria-hidden="true" />
        <span className="stop-body">Open</span>
      </li>
    )
  }
  return (
    <li className={`stop stop-booked${isNew.has(talk._id) ? ' is-new' : ''}`} style={trackStyle(talk.track)}>
      <time>{talk.start}</time>
      <span className="marker" aria-hidden="true" />
      <div className="stop-body">
        <p className="stop-title">{talk.title}</p>
        <p className="stop-meta">
          {talk.room}, {talk.speaker}
        </p>
        <p className="stop-track">{talk.track} track, until {talk.end}</p>
      </div>
    </li>
  )
}
