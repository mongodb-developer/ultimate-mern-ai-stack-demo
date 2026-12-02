import type { ReactNode } from 'react'

/**
 * Renders the agent's replies, which use **bold**, paragraphs, and "- " bullets
 * (sometimes nested). Builds React elements, never raw HTML.
 */
export function Reply({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: ListItem[] | null = null

  const flushList = () => {
    if (list) blocks.push(<BulletList key={blocks.length} items={list} />)
    list = null
  }

  for (const raw of text.split('\n')) {
    const bullet = raw.match(/^(\s*)[-*•]\s+(.*)$/)
    if (bullet) {
      const depth = bullet[1].length >= 2 ? 1 : 0
      list ??= []
      const parent = list.at(-1)
      if (depth === 1 && parent) parent.children.push(bullet[2])
      else list.push({ text: bullet[2], children: [] })
      continue
    }
    flushList()
    if (raw.trim()) blocks.push(<p key={blocks.length}>{inline(raw.trim())}</p>)
  }
  flushList()

  return <div className="reply">{blocks}</div>
}

interface ListItem {
  text: string
  children: string[]
}

function BulletList({ items }: { items: ListItem[] }) {
  return (
    <ul>
      {items.map((item, i) => (
        <li key={i}>
          {inline(item.text)}
          {item.children.length > 0 && (
            <ul>
              {item.children.map((child, j) => (
                <li key={j}>{inline(child)}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}

function inline(text: string): ReactNode[] {
  return text
    .replace(/^#{1,6}\s+/, '')
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
    )
}
