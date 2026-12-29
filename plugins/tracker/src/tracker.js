/** Open tasks as an owner wants to see them: first what waits, perhaps for them. */
export function groups(tasks) {
  const known = [['Waiting', 'waiting'], ['Active', 'active'], ['Open', 'open']].map(([heading, status]) => [heading, tasks.filter(t => t.status === status)])
  const rest = tasks.filter(t => !['waiting', 'active', 'open'].includes(t.status))
  return [...known, ...(rest.length ? [['Without a proper status', rest]] : [])]
}
