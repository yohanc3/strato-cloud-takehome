import { useMemo } from 'react'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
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
    sortingFn: 'text',
    cell: ({ row }) => <span className="font-medium text-zinc-950">{row.original.name}</span>,
  },
  { accessorKey: 'createdAt', header: 'Create Date', sortingFn: 'basic', cell: dateCell },
  {
    accessorKey: 'passwordChangedAt',
    header: 'Password Changed Date',
    sortingFn: 'basic',
    cell: dateCell,
  },
  {
    accessorKey: 'passwordAge',
    header: 'Days since change',
    filterFn: (row) => passwordOverdue(row.original),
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
  { accessorKey: 'lastAccessAt', header: 'Last Access Date', sortingFn: 'basic', cell: dateCell },
  {
    accessorKey: 'accessAge',
    header: 'Days since access',
    filterFn: (row) => inactive(row.original),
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
    sortingFn: 'basic',
    filterFn: 'equals',
    cell: ({ row }) =>
      row.original.mfa ? (
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <CircleCheck className="size-4" /> Yes
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-zinc-600">
          <CircleMinus className="size-4" /> No
        </span>
      ),
  },
]

export function UsersTable({ users, today }: { users: User[]; today: number }) {
  const data = useMemo(
    () =>
      users.map((user) => ({
        ...user,
        passwordAge: daysSince(user.passwordChangedAt, today),
        accessAge: daysSince(user.lastAccessAt, today),
      })),
    [users, today],
  )

  const table = useReactTable({
    data,
    columns,
    getRowId: (user) => String(user.id),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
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
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Users
          <span
            className="rounded-md bg-zinc-100 px-2 py-0.5 text-sm font-medium text-zinc-600"
            aria-live="polite"
          >
            {rows.length}
          </span>
        </h1>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium shadow-xs hover:bg-muted">
            <ListFilter className="size-4" /> Filters
            {activeFilters.length > 0 && (
              <span className="text-indigo-700">{activeFilters.length}</span>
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
              className="flex cursor-pointer items-center gap-2 rounded-md bg-zinc-100 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-200"
              onClick={() => column.setFilterValue(undefined)}
            >
              {label} <X className="size-3.5" />
            </button>
          ))}
          <button
            className="cursor-pointer px-2 text-sm font-medium text-indigo-700 hover:underline"
            onClick={() => table.resetColumnFilters()}
          >
            Clear filters
          </button>
        </div>
      )}
      <div className="mt-5 overflow-hidden rounded-xl border">
        <Table aria-label="Users" className="tabular-nums">
          <TableHeader className="bg-zinc-50">
            <TableRow>
              {table.getFlatHeaders().map(({ id, column }) => {
                const direction = column.getIsSorted()
                const Arrow =
                  direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ArrowUpDown
                return (
                  <TableHead
                    key={id}
                    scope="col"
                    className="px-4 first:pl-5 first:sticky first:left-0 first:z-10 first:bg-zinc-50"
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
                      className="flex w-full cursor-pointer flex-col items-start py-2.5 text-[13px] text-zinc-700 hover:text-indigo-700"
                    >
                      <span className="flex items-center gap-1.5">
                        {String(column.columnDef.header)}
                        <Arrow
                          className={
                            direction ? 'size-3.5 text-indigo-600' : 'size-3.5 text-zinc-400'
                          }
                        />
                      </span>
                      {thresholdHints[id] && (
                        <span className="flex items-center gap-1 text-xs font-normal text-zinc-600">
                          <span aria-hidden="true" className="size-2.5 rounded-xs bg-red-700" />
                          <span className="sr-only">Red</span>
                          → {thresholdHints[id]}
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
                    className="h-14 px-4 text-zinc-700 first:pl-5 first:sticky first:left-0 first:bg-white"
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  {users.length ? 'No users match these filters.' : 'No users yet.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
