// Decision S15 — an empty board: only the mother windows, nothing in them, no
// edges. A copy of the app's rule (KRNL0 src/shared/sync/blank.ts): the one
// board shape a damaged or brand-new board has, which the server never lets
// replace a board with content unless the device says it means it.

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const hasItems = (v: unknown): boolean =>
  Array.isArray(v) ? v.length > 0 : isObject(v) ? Object.values(v).some(hasItems) : false

export function isBlankBoard(body: unknown): boolean {
  if (!isObject(body)) return false
  const nodes = Array.isArray(body.nodes) ? body.nodes : []
  const edges = Array.isArray(body.edges) ? body.edges : []
  if (edges.length > 0) return false
  return nodes.every((n) => isObject(n) && n.isMother === true && !hasItems(n.state))
}

/** Windows and items in a board, for the history list. */
export function boardSummary(body: unknown): { nodes: number; items: number } | null {
  if (!isObject(body) || !Array.isArray(body.nodes)) return null
  let items = 0
  const count = (v: unknown): void => {
    if (Array.isArray(v)) { items += v.length; return }
    if (isObject(v)) for (const x of Object.values(v)) count(x)
  }
  for (const n of body.nodes) if (isObject(n) && n.isMother === true) count(n.state)
  return { nodes: body.nodes.length, items }
}
