import type { UsersQuery } from './usersQuery'

export type User = {
  id: number
  name: string
  createdAt: string
  passwordChangedAt: string
  lastAccessAt: string
  mfa: boolean
}

export type UsersPage = { users: User[]; total: number }

export async function getUsers(query: UsersQuery): Promise<UsersPage> {
  // A sort or filter keeps the selected page size. Only the All option requests every row.
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  })

  // TanStack represents sorting as a list, but this table allows one active column.
  const [sort] = query.sorting
  if (sort) {
    params.set('sort', sort.id)
    params.set('order', sort.desc ? 'desc' : 'asc')
  }

  // Translate the day-count columns into the API's boolean filters.
  for (const { id, value } of query.filters) {
    if (id === 'mfa') params.set('mfa', String(value))
    if (id === 'passwordAge') params.set('passwordOverdue', 'true')
    if (id === 'accessAge') params.set('inactive', 'true')
  }

  const response = await fetch(`/api/users?${params}`)
  if (!response.ok) {
    throw new Error(`Failed to load users (HTTP ${response.status})`)
  }

  return response.json()
}
