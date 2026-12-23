import { useEffect, useState } from 'react'
import { CalendarDays, Layers } from 'lucide-react'
import { getUsers, type User } from './api'
import { UsersTable } from './components/UsersTable'
import { DAY_MS, formatDate, todayUTC } from './dates'

function App() {
  const [users, setUsers] = useState<User[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [today, setToday] = useState(todayUTC)

  useEffect(() => {
    if (status !== 'loading') return

    // Let the request finish, but ignore results from a previous mount.
    let current = true
    getUsers()
      .then((data) => {
        if (!current) return
        setUsers(data)
        setStatus('ready')
      })
      .catch(() => {
        if (current) setStatus('error')
      })
    return () => {
      current = false
    }
  }, [status])

  useEffect(() => {
    const midnight = today + DAY_MS
    const timer = setTimeout(() => setToday(todayUTC()), midnight - Date.now())
    return () => clearTimeout(timer)
  }, [today])

  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Layers className="size-6 text-indigo-600" strokeWidth={2.5} />
            Strato Cloud
          </div>
          <div className="flex items-center gap-2 text-sm text-zinc-600">
            <CalendarDays className="size-4" />
            {formatDate(today)} UTC
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
        {status === 'loading' && <p role="status">Loading users…</p>}
        {status === 'error' && (
          <div role="alert">
            <p>Couldn’t load users. Check the API connection and try again.</p>
            <button
              className="mt-4 cursor-pointer rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted"
              onClick={() => setStatus('loading')}
            >
              Retry
            </button>
          </div>
        )}
        {status === 'ready' && <UsersTable users={users} today={today} />}
      </main>
    </>
  )
}

export default App
