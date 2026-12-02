import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { sendChat } from './api'
import { Reply } from './Reply'

interface Message {
  id: number
  role: 'you' | 'concierge' | 'error'
  text: string
}

const EXAMPLES = [
  "I'm new to AI agents. What should I see on Thursday?",
  'Find Data talks on Friday morning.',
  "I'm burned out. Is there a talk for that?",
  "What's on my schedule?",
]

export function ChatPanel({ onReply }: { onReply: () => void }) {
  // The chat starts empty on each page load. The concierge still remembers
  // earlier conversations on the server.
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [waiting, setWaiting] = useState(false)
  const nextId = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages, waiting])

  async function send(text: string) {
    const message = text.trim()
    if (!message || waiting) return
    const add = (role: Message['role'], body: string) =>
      setMessages((m) => [...m, { id: nextId.current++, role, text: body }])

    add('you', message)
    setDraft('')
    setWaiting(true)
    try {
      add('concierge', await sendChat(message))
    } catch (err) {
      add('error', `The concierge couldn't answer. ${err instanceof Error ? err.message : ''} Try sending your message again.`)
    } finally {
      setWaiting(false)
      onReply()
      inputRef.current?.focus()
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send(draft)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send(draft)
    }
  }

  return (
    <section className="chat" aria-label="Chat with the concierge">
      <div className="chat-log" aria-live="polite">
        {messages.length === 0 ? (
          <div className="welcome">
            <h1>What do you want to learn at the conference?</h1>
            <p>
              Tell me what you're working on or curious about. I'll find talks on Thursday and Friday, check
              them against your schedule, and add the ones you pick.
            </p>
            <ul className="examples" aria-label="Example questions">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <button type="button" onClick={() => void send(example)} disabled={waiting}>
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol className="messages">
            {messages.map((m) => (
              <li key={m.id} className={`message message-${m.role}`}>
                <span className="visually-hidden">{m.role === 'you' ? 'You said:' : 'Concierge:'}</span>
                {m.role === 'concierge' ? <Reply text={m.text} /> : <p>{m.text}</p>}
              </li>
            ))}
            {waiting && (
              <li className="message message-waiting">
                <span className="pulse" aria-hidden="true" />
                Checking the program
              </li>
            )}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <form className="composer" onSubmit={onSubmit}>
        <label htmlFor="message" className="visually-hidden">
          Message the concierge
        </label>
        <textarea
          id="message"
          ref={inputRef}
          rows={1}
          value={draft}
          placeholder="Ask about talks, topics, or your schedule"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={2000}
          autoFocus
        />
        <button type="submit" disabled={waiting || !draft.trim()}>
          Send
        </button>
      </form>
    </section>
  )
}
