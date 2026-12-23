import { useMemo } from 'react'
import {
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CircleCheck,
  CircleMinus,
  ListFilter,
  X,
} from 'lucide-react'
import type { User } from '../api'
import type { UsersQuery } from '../usersQuery'
import { daysSince, formatDate, INACTIVE_AFTER_DAYS, PASSWORD_LIMIT_DAYS } from '../dates'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from './ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table'

type UserRow = User & { passwordAge: number; accessAge: number }

const passwordLabel = `Password older than ${PASSWORD_LIMIT_DAYS} days`
const inactiveLabel = `Inactive for ${INACTIVE_AFTER_DAYS}+ days`

const thresholdHints: Record<string, string> = {
  passwordAge: `>${PASSWORD_LIMIT_DAYS} days`,
  accessAge: `≥${INACTIVE_AFTER_DAYS} days`,
}

const mfaFilters = [
  { label: 'Any status', value: 'all' },
  { label: 'MFA enabled', value: true },
  { label: 'MFA disabled', value: false },
]

const passwordOverdue = (user: UserRow): boolean => user.passwordAge > PASSWORD_LIMIT_DAYS
const inactive = (user: UserRow): boolean => user.accessAge >= INACTIVE_AFTER_DAYS

const dateCell = ({ getValue }: { getValue: () => unknown }): string => {
  // TanStack gives us getValue() to read this user's date from the field named by accessorKey.
  // React displays the returned text in the cell. Sorting still uses the original date.
  return formatDate(String(getValue()))
}

const columns: ColumnDef<UserRow>[] = [
  {
    accessorKey: 'name',
    header: 'Human User',
    cell: ({ row }) => <span className="font-medium text-navy">{row.original.name}</span>,
  },
  { accessorKey: 'createdAt', header: 'Create Date', cell: dateCell },
  {
    accessorKey: 'passwordChangedAt',
    header: 'Password Changed Date',

    cell: dateCell,
  },
  {
    accessorKey: 'passwordAge',
    header: 'Days since change',
    cell: ({ row }) =>
      passwordOverdue(row.original) ? (
        <span className="font-semibold text-red-700">
          {row.original.passwordAge}
          <span className="sr-only"> days, {passwordLabel}</span>
        </span>
      ) : (
        row.original.passwordAge
      ),
  },
  { accessorKey: 'lastAccessAt', header: 'Last Access Date', cell: dateCell },
  {
    accessorKey: 'accessAge',
    header: 'Days since access',
    cell: ({ row }) =>
      inactive(row.original) ? (
        <span className="font-semibold text-red-700">
          {row.original.accessAge}
          <span className="sr-only"> days, {inactiveLabel}</span>
        </span>
      ) : (
        row.original.accessAge
      ),
  },
  {
    accessorKey: 'mfa',
    header: 'MFA',

    cell: ({ row }) =>
      row.original.mfa ? (
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <CircleCheck className="size-4" /> Yes
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-brand-muted">
          <CircleMinus className="size-4" /> No
        </span>
      ),
  },
]

type UsersTableProps = {
  users: User[]
  total: number
  today: number
  query: UsersQuery
  onChange: (query: UsersQuery) => void
}

export function UsersTable({ users, total, today, query, onChange }: UsersTableProps) {
  const { page, pageSize, sorting, filters } = query
  // The range starts after all rows on earlier pages.
  const offset = pageSize === 'all' ? 0 : page * pageSize
  // Compute the displayed day counts only for the users returned by Go.
  const data = useMemo(
    () =>
      users.map((user) => ({
        ...user,
        passwordAge: daysSince(user.passwordChangedAt, today),
        accessAge: daysSince(user.lastAccessAt, today),
      })),
    [users, today],
  )

  // React Compiler is disabled, and the table instance stays local to this component.
  // oxlint-disable-next-line react/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getRowId: (user) => String(user.id),
    getCoreRowModel: getCoreRowModel(),
    // SQLite has already filtered, sorted and paged these rows.
    manualFiltering: true,
    manualSorting: true,
    manualPagination: true,
    // The day-count filters hold a checkbox value, not a numeric range.
    defaultColumn: { filterFn: 'equals' },
    state: { sorting, columnFilters: filters },

    // A new sort or filter starts on the first page of the new results.
    onSortingChange: (update) =>
      onChange({ ...query, page: 0, sorting: functionalUpdate(update, sorting) }),
    onColumnFiltersChange: (update) =>
      onChange({ ...query, page: 0, filters: functionalUpdate(update, filters) }),
    enableMultiSort: false,
    sortDescFirst: false,
  })
  const mfa = table.getColumn('mfa')!
  const warningFilters = [
    {
      column: table.getColumn('passwordAge')!,
      label: passwordLabel,
    },
    { column: table.getColumn('accessAge')!, label: inactiveLabel },
  ]
  const mfaValue = mfa.getFilterValue() ?? 'all'
  const activeFilters = [
    { column: mfa, label: mfaValue ? 'MFA enabled' : 'MFA disabled' },
    ...warningFilters,
  ].filter(({ column }) => column.getIsFiltered())
  const rows = table.getRowModel().rows

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-3xl">
          Users &amp; Access Dashboard
        </h1>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex cursor-pointer items-center gap-2 rounded-lg bg-mint px-4 py-2 text-sm font-semibold text-navy hover:bg-mint/85">
            <ListFilter className="size-4" /> Filters
            {activeFilters.length > 0 && (
              <span className="text-slate-ink">{activeFilters.length}</span>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuGroup>
              <DropdownMenuLabel>MFA status</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={mfaValue}
                onValueChange={(value) => mfa.setFilterValue(value === 'all' ? undefined : value)}
              >
                {mfaFilters.map(({ label, value }) => (
                  <DropdownMenuRadioItem key={label} value={value} closeOnClick={false}>
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Password and access</DropdownMenuLabel>
              {warningFilters.map(({ column, label }) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.getIsFiltered()}
                  closeOnClick={false}
                  onCheckedChange={(checked) => column.setFilterValue(checked ? true : undefined)}
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {activeFilters.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeFilters.map(({ column, label }) => (
            <button
              key={column.id}
              aria-label={`Remove filter: ${label}`}
              className="flex cursor-pointer items-center gap-2 rounded-md bg-mint/20 px-2.5 py-1.5 text-xs font-medium hover:bg-mint/35"
              onClick={() => column.setFilterValue(undefined)}
            >
              {label} <X className="size-3.5" />
            </button>
          ))}
          <button
            className="cursor-pointer px-2 text-sm font-medium text-slate-ink hover:underline"
            onClick={() => table.resetColumnFilters()}
          >
            Clear filters
          </button>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-ink">
        <label className="flex items-center gap-2">
          Rows per page
          <select
            className="rounded-md border px-2 py-1.5"
            value={pageSize}
            onChange={(event) => {
              const value = event.target.value
              onChange({ ...query, page: 0, pageSize: value === 'all' ? 'all' : Number(value) })
            }}
          >
            {[10, 25, 50, 100].map((size) => (
              <option key={size}>{size}</option>
            ))}
            <option value="all">All</option>
          </select>
        </label>
        <div className="flex items-center gap-3">
          <span aria-live="polite" className="tabular-nums">
            {rows.length ? offset + 1 : 0}–{rows.length ? offset + rows.length : 0} of {total}
          </span>
          <button
            className="cursor-pointer rounded-md border px-3 py-1.5 hover:bg-muted disabled:cursor-default disabled:opacity-40"
            disabled={page === 0}
            onClick={() => onChange({ ...query, page: page - 1 })}
          >
            Previous
          </button>
          <button
            className="cursor-pointer rounded-md border px-3 py-1.5 hover:bg-muted disabled:cursor-default disabled:opacity-40"
            disabled={pageSize === 'all' || offset + rows.length >= total}
            onClick={() => onChange({ ...query, page: page + 1 })}
          >
            Next
          </button>
        </div>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border">
        <Table aria-label="Users" className="tabular-nums">
          <TableHeader className="bg-muted">
            <TableRow>
              {table.getFlatHeaders().map(({ id, column }) => {
                const direction = column.getIsSorted()
                const Arrow =
                  direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ArrowUpDown
                return (
                  <TableHead
                    key={id}
                    scope="col"
                    className="px-4 first:pl-5 first:sticky first:left-0 first:z-10 first:bg-muted"
                    aria-sort={
                      direction === 'asc'
                        ? 'ascending'
                        : direction === 'desc'
                          ? 'descending'
                          : undefined
                    }
                  >
                    <button
                      onClick={column.getToggleSortingHandler()}
                      className="flex w-full cursor-pointer flex-col items-start py-2.5 text-[13px] text-slate-ink hover:text-teal-800"
                    >
                      <span className="flex items-center gap-1.5">
                        {String(column.columnDef.header)}
                        <Arrow
                          className={
                            direction ? 'size-3.5 text-navy' : 'size-3.5 text-brand-muted/70'
                          }
                        />
                      </span>
                      {thresholdHints[id] && (
                        <span className="flex items-center gap-1 text-xs font-normal text-brand-muted">
                          <span aria-hidden="true" className="size-2.5 rounded-xs bg-red-700" />
                          <span className="sr-only">Red</span>→ {thresholdHints[id]}
                        </span>
                      )}
                    </button>
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className="h-14 px-4 text-slate-ink first:pl-5 first:sticky first:left-0 first:bg-white"
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  {filters.length ? 'No users match these filters.' : 'No users yet.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
