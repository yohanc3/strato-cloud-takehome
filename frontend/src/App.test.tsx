// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import type { User } from './api'

const alice: User = {
  id: 1,
  name: 'Alice',
  createdAt: '2022-09-12',
  passwordChangedAt: '2025-01-01',
  lastAccessAt: '2025-10-04',
  mfa: true,
}
const bob: User = {
  id: 2,
  name: 'Bob',
  createdAt: '2021-10-01',
  passwordChangedAt: '2024-12-31',
  lastAccessAt: '2025-10-03',
  mfa: false,
}
const cara = { ...bob, id: 3, name: 'Cara', lastAccessAt: '2026-01-01', mfa: true }
const dan = { ...alice, id: 4, name: 'Dan', lastAccessAt: '2025-09-01', mfa: false }
const users = [alice, bob, cara, dan]

const fetchUsers = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-01T23:30:00Z'))
  vi.stubGlobal('fetch', fetchUsers)
})

afterEach(() => {
  cleanup()
  fetchUsers.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function pageResponse(users: User[], total = users.length): Response {
  return Response.json({ users, total })
}

async function renderUsers(data: User[] = users) {
  fetchUsers.mockResolvedValueOnce(pageResponse(data))
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('table', { name: 'Users' })
  return user
}

async function openFilters(user: ReturnType<typeof userEvent.setup>) {
  screen.getByRole('button', { name: 'Filters' }).focus()
  await user.keyboard('{Enter}')
}

function visibleNames() {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)
}

it('fetches the users endpoint and displays dates, day counts and MFA status', async () => {
  await renderUsers([
    { ...alice, passwordChangedAt: '2025-12-31', lastAccessAt: '2026-01-01' },
    bob,
  ])
  expect(fetchUsers).toHaveBeenCalledWith('/api/users?page=0&pageSize=25')
  const row = within(screen.getByRole('row', { name: /Alice/ }))
  expect(row.getAllByRole('cell').map((cell) => cell.textContent?.trim())).toEqual([
    'Alice',
    'Sep 12 2022',
    'Dec 31 2025',
    '1',
    'Jan 1 2026',
    '0',
    'Yes',
  ])
  expect(screen.getByRole('row', { name: /Bob/ })).toHaveTextContent('No')
})

it('flags passwords after 365 days and inactivity starting at 90 days independently', async () => {
  await renderUsers()
  const aliceRow = screen.getByRole('row', { name: /Alice/ })
  const bobRow = screen.getByRole('row', { name: /Bob/ })

  expect(aliceRow).not.toHaveTextContent('Password older')
  expect(aliceRow).not.toHaveTextContent('Inactive')
  expect(bobRow).toHaveTextContent('Password older')
  expect(bobRow).toHaveTextContent('Inactive')

  expect(screen.getByRole('row', { name: /Cara/ })).not.toHaveTextContent('Inactive')
  expect(screen.getByRole('row', { name: /Dan/ })).not.toHaveTextContent('Password older')
})

it.each([
  ['Password older than 365 days', 'passwordOverdue', [bob, cara]],
  ['Inactive for 90+ days', 'inactive', [bob, dan]],
] as const)('filters by %s', async (label, filter, matches) => {
  const user = await renderUsers()
  fetchUsers.mockResolvedValueOnce(pageResponse([...matches]))
  await openFilters(user)
  await user.click(screen.getByRole('menuitemcheckbox', { name: label }))
  await user.keyboard('{Escape}')
  expect(fetchUsers).toHaveBeenLastCalledWith(`/api/users?page=0&pageSize=25&${filter}=true`)
  expect(visibleNames()).toEqual(matches.map((user) => user.name))
})

it('combines warnings with MFA and clears filters after an empty result', async () => {
  const user = await renderUsers()
  fetchUsers
    .mockResolvedValueOnce(pageResponse([alice, cara]))
    .mockResolvedValueOnce(pageResponse([cara]))
    .mockResolvedValueOnce(pageResponse([]))
    .mockResolvedValueOnce(pageResponse([bob]))
    .mockResolvedValueOnce(pageResponse(users))
  await openFilters(user)
  await user.click(screen.getByRole('menuitemradio', { name: 'MFA enabled' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /Password older/ }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /Inactive/ }))
  await user.keyboard('{Escape}')
  expect(fetchUsers).toHaveBeenLastCalledWith(
    '/api/users?page=0&pageSize=25&mfa=true&passwordOverdue=true&inactive=true',
  )
  expect(screen.getByText('No users match these filters.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Remove filter: MFA enabled' }))
  expect(visibleNames()).toEqual(['Bob'])
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(visibleNames()).toEqual(users.map((u) => u.name))
})

it('requests the next page and can switch back to all users', async () => {
  const user = userEvent.setup()
  const firstPage = Array.from({ length: 25 }, (_, id) => ({ ...alice, id: id + 10 }))
  fetchUsers
    .mockResolvedValueOnce(pageResponse(firstPage, 26))
    .mockResolvedValueOnce(pageResponse([bob], 26))
    .mockResolvedValueOnce(pageResponse([...firstPage, bob]))
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Next' }))
  expect(fetchUsers).toHaveBeenLastCalledWith('/api/users?page=1&pageSize=25')
  expect(screen.getByText('26–26 of 26')).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('Rows per page'), 'all')
  expect(fetchUsers).toHaveBeenLastCalledWith('/api/users?page=0&pageSize=all')
  expect(screen.getByText('1–26 of 26')).toBeInTheDocument()
})

it('shows an empty state when the API returns no users', async () => {
  await renderUsers([])
  expect(screen.getByText('No users yet.')).toBeInTheDocument()
})

it('recovers from an HTTP error on retry', async () => {
  fetchUsers
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(pageResponse([alice]))
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load users')
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('Alice')).toBeInTheDocument()
  expect(fetchUsers).toHaveBeenCalledTimes(2)
})
