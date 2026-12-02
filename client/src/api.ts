export type Day = 'Thursday' | 'Friday'
export type Track = 'AI' | 'Web' | 'Data' | 'DevOps' | 'Career'

export interface Talk {
  _id: string
  title: string
  speaker: string
  day: Day
  track: Track
  room: string
  start: string
  end: string
}

/** No login: each browser gets an ID on its first visit and keeps it. */
export function getUserId(): string {
  const key = 'concierge-user-id'
  let id = localStorage.getItem(key)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(key, id)
  }
  return id
}

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json()
    if (typeof body?.error === 'string') return body.error
  } catch {
    // Not JSON; fall through.
  }
  return `The server responded with ${res.status}.`
}

export async function sendChat(message: string): Promise<string> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: getUserId(), message }),
  })
  if (!res.ok) throw new Error(await readError(res))
  const body = (await res.json()) as { reply: string }
  return body.reply
}

export async function fetchSchedule(): Promise<Talk[]> {
  const res = await fetch(`/api/schedule/${encodeURIComponent(getUserId())}`)
  if (!res.ok) throw new Error(await readError(res))
  return res.json()
}
