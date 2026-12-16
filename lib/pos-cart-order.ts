export function appendCartItemIds(currentIds: string[], addedIds: string[]) {
  const orderedIds = [...currentIds]
  const knownIds = new Set(currentIds)

  for (const id of addedIds) {
    if (!id || knownIds.has(id)) continue
    knownIds.add(id)
    orderedIds.push(id)
  }

  return orderedIds
}

export function orderCartItemsByIds<T extends { id: string }>(items: T[], orderedIds: string[] | null) {
  if (orderedIds === null) return [...items]

  const itemsById = new Map(items.map((item) => [item.id, item]))
  return orderedIds.flatMap((id) => {
    const item = itemsById.get(id)
    return item ? [item] : []
  })
}
