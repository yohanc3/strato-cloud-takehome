export type User = {
  id: number
  name: string
  createdAt: string
  passwordChangedAt: string
  lastAccessAt: string
  mfa: boolean
}

export async function getUsers(): Promise<User[]> {
  const response = await fetch('/api/users')

  if (!response.ok) {
    throw new Error(`Failed to load users (HTTP ${response.status})`)
  }

  return response.json()
}
