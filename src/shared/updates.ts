export const GITHUB_RELEASES_URL = 'https://github.com/kmaster4321/battletech-logistics-releases/releases/latest'

export function isNewerVersion(latest: string, current: string): boolean {
  const parse = (value: string) => value.replace(/^v/i, '').split('.').map((part) => Number(part) || 0)
  const a = parse(latest)
  const b = parse(current)
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const left = a[i] || 0
    const right = b[i] || 0
    if (left > right) return true
    if (left < right) return false
  }
  return false
}

export function formatReleaseNotes(notes: unknown): string {
  if (!notes) return ''
  if (typeof notes === 'string') return stripMarkup(notes)
  if (Array.isArray(notes)) {
    return notes
      .map((entry) => {
        if (typeof entry === 'string') return stripMarkup(entry)
        if (entry && typeof entry === 'object' && 'note' in entry) return stripMarkup(String((entry as { note?: unknown }).note || ''))
        return ''
      })
      .filter(Boolean)
      .join('\n\n')
  }
  return ''
}

function stripMarkup(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
