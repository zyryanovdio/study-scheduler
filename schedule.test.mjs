import test from 'node:test'
import assert from 'node:assert/strict'
import { schedule, measured } from './schedule.mjs'

const start = '2026-03-30'
const data = () => ({
  settings: { days: [1,2,3,4,5], minutes: 20, overrides: {}, exam: '2026-04-07' },
  history: [], progress: {},
})
const topics = [{id:1, group:'a', minutes:12}, {id:2, group:'b', minutes:18}]

test('respect availability and reserve time for a final mock exam', () => {
  const plan = schedule(data(), topics, start)
  assert.equal(plan.at(-1).k, '2026-04-06')
  assert.ok(plan.at(-1).items.some(i => i.mock))
  assert.equal(plan[5].budget, 0)
  for (const day of plan) assert.ok(day.items.reduce((s,i) => s + i.min, 0) <= day.budget)
})

test('review gaps first, without changing progress while planning', () => {
  const state = data()
  state.progress[2] = {attempts:1, gaps:[1], due:start}
  state.settings.overrides[start] = 2
  const [first] = schedule(state, topics, start)
  assert.equal(first.items[0].id, 2)
  assert.equal(first.items[0].partial, true)
  assert.equal(state.progress[2].due, start)
})

test('incomplete attempts do not bias cost estimates', () => {
  const state = data()
  state.history.push({date:start, seconds:300, results:[
    {id:1, review:false, seconds:3000, complete:false},
    {id:1, review:false, seconds:180},
  ]})
  assert.equal(measured(topics[0], state), 9)
  assert.equal(schedule(state, topics, start)[0].budget, 15)
})
