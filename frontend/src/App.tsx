import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { getUsers, type UsersPage } from './api'
import { UsersTable } from './components/UsersTable'
import type { UsersQuery } from './usersQuery'
import { DAY_MS, formatDate, todayUTC } from './dates'

function App() {
  const [query, setQuery] = useState<UsersQuery>({
    page: 0,
    pageSize: 25,
    sorting: [],
    filters: [],
  })
  const [result, setResult] = useState<UsersPage>()
  const [failed, setFailed] = useState(false)
  const [today, setToday] = useState(todayUTC)

  // At UTC midnight the set of users matching a day threshold can change.
  useEffect(() => {
    if (failed) return

    // Let the request finish, but ignore results from an earlier query or mount.
    let current = true
    getUsers(query)
      .then((data) => {
        if (current) setResult(data)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [query, today, failed])

  useEffect(() => {
    const midnight = today + DAY_MS
    const timer = setTimeout(() => setToday(todayUTC()), midnight - Date.now())
    return () => clearTimeout(timer)
  }, [today])

  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-8">
          <img
            src="/stratocloud.svg"
            alt="StratoCloud"
            width="263"
            height="37"
            className="h-auto w-36 sm:w-48"
          />
          <div className="flex items-center gap-2 text-xs text-white/90 sm:text-sm">
            <CalendarDays className="hidden size-4 text-mint sm:block" />
            <span className="text-right">
              <span className="block text-mint sm:inline">As of</span> {formatDate(today)} UTC
            </span>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
        {!failed && !result && <p role="status">Loading users…</p>}
        {failed && (
          <div role="alert">
            <p>Couldn’t load users. Check the API connection and try again.</p>
            <button
              className="mt-4 cursor-pointer rounded-md bg-mint px-4 py-2 text-sm font-medium text-navy hover:bg-mint/80"
              onClick={() => setFailed(false)}
            >
              Retry
            </button>
          </div>
        )}
        {!failed && result && (
          <UsersTable {...result} today={today} query={query} onChange={setQuery} />
        )}
      </main>
    </>
  )
}

export default App
