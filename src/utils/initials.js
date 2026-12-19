/** "Siva Kumar" -> "SK", "arun" -> "A", "" -> "?". */
export function getInitials(name) {
  const words = String(name ?? '')
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0][0]
  const second = words.length > 1 ? words[words.length - 1][0] : ''
  return `${first}${second}`.toUpperCase()
}
