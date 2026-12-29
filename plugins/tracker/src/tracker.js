const OPEN = ['doing', 'next', 'waiting']
const CLOSED = ['done', 'dropped']

/** Open tasks as an owner wants to see them: first what waits for their answer. */
export function groups(tasks) {
  const asks = t => t.state === 'waiting' && Boolean(t.question)
  const known = tasks.filter(t => OPEN.includes(t.state))
  const rest = tasks.filter(t => !OPEN.includes(t.state))
  return [
    ['Questions for the owner', known.filter(asks)],
    ['Doing', known.filter(t => t.state === 'doing')],
    ['Next', known.filter(t => t.state === 'next')],
    ['Waiting', known.filter(t => t.state === 'waiting' && !asks(t))],
    ...(rest.length ? [['Without a proper state', rest]] : []),
  ]
}

export function detail(task, archived) {
  if (archived) return [`${task.state || 'no state'}: ${task.result || 'no result'}`]
  if (task.state !== 'waiting') return []
  return [...(task.question ? [`Question: ${task.question}`] : []), ...(task.waiting_for ? [`Waits for: ${task.waiting_for}`] : [])]
}

/** What the state of a task does not fit: its folder, the heading its line stands under, and the fields that belong to it. */
export function stateFaults(task, archived, heading) {
  const { state = '' } = task
  if (![...OPEN, ...CLOSED].includes(state)) return [`state is "${state}", not one of ${[...OPEN, ...CLOSED].join(', ')}`]
  if (OPEN.includes(state) === archived) return [archived ? `is ${state}, but lies in the archive` : `is ${state}, but does not lie in the archive`]
  return [
    ...(!archived && heading !== undefined && heading.toLowerCase() !== state ? [`is ${state}, but its line stands under "${heading || 'no heading'}"`] : []),
    ...(state === 'waiting' && !task.question && !task.waiting_for ? ['waits, but has neither question nor waiting_for'] : []),
    ...(state !== 'waiting' && !archived && (task.question || task.waiting_for) ? [`is ${state}, but still has question or waiting_for`] : []),
    ...(archived && !task.result ? ['is closed, but has no result'] : []),
  ]
}
