import type { ColumnFiltersState, SortingState } from '@tanstack/react-table'

export type UsersQuery = {
  page: number
  pageSize: number | 'all'
  sorting: SortingState
  filters: ColumnFiltersState
}
