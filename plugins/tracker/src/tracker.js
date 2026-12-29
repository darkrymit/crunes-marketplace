/** Open tasks as an owner wants to see them: first what waits, perhaps for them. */
export function groups(tasks) {
  const known = [['Waiting', 'waiting'], ['Active', 'active'], ['Open', 'open']].map(([heading, status]) => [heading, tasks.filter(t => t.status === status)])
  const rest = tasks.filter(t => !['waiting', 'active', 'open'].includes(t.status))
  return [...known, ...(rest.length ? [['Without a proper status', rest]] : [])]
}

/** What a waiting task waits for stands at the top of its text. */
export const detail = (task, archived) => (archived || task.status !== 'waiting' ? [] : [task.body.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').slice(0, 300)].filter(Boolean))
