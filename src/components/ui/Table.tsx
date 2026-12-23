import { type ReactNode, useMemo, useState, useRef, useEffect } from 'react';
import { cn } from '@/utils/helpers';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  accessor: (item: T) => ReactNode;
  sortable?: boolean;
  width?: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyAccessor: (item: T) => string;
  striped?: boolean;
  hoverable?: boolean;
  defaultSortKey?: string;
  defaultSortDirection?: 'asc' | 'desc';
  onSort?: (key: string, direction: 'asc' | 'desc') => void;
  emptyMessage?: string;
  loading?: boolean;
  loadingRows?: number;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
  selection?: {
    selectedKeys: string[];
    onSelectionChange: (keys: string[]) => void;
  };
  rowClassName?: (item: T) => string;
}

function SortableHeader({ column, sortKey, sortDirection, onSort }: { column: Column<any>; sortKey?: string; sortDirection?: 'asc' | 'desc'; onSort?: (key: string, direction: 'asc' | 'desc') => void }) {
  if (!column.sortable || !onSort) {
    return <th className={cn('px-4 py-3 text-left', column.className)}>{column.header}</th>;
  }

  const isSorted = sortKey === column.key;
  const nextDirection = isSorted && sortDirection === 'asc' ? 'desc' : 'asc';

  return (
    <button
      onClick={() => onSort(column.key, nextDirection)}
      className={cn(
        'px-4 py-3 text-left font-medium text-wellness-700 dark:text-wellness-300',
        'hover:bg-wellness-100 dark:hover:bg-wellness-800',
        'transition-colors cursor-pointer select-none flex items-center gap-1.5',
        column.className
      )}
      style={{ width: column.width }}
    >
      {column.header}
      {isSorted ? (
        sortDirection === 'asc' ? (
          <ChevronUp className="h-4 w-4 text-primary-600" />
        ) : (
          <ChevronDown className="h-4 w-4 text-primary-600" />
        )
      ) : (
        <ChevronsUpDown className="h-4 w-4 text-wellness-400" />
      )}
    </button>
  );
}

export function Table<T>({
  columns,
  data,
  keyAccessor,
  striped = true,
  hoverable = true,
  sortable = false,
  defaultSortKey,
  defaultSortDirection = 'asc',
  onSort,
  emptyMessage = 'No data available',
  loading = false,
  loadingRows = 5,
  pagination,
  selection,
  rowClassName,
}: TableProps<T>) {
  const [sortKey, setSortKey] = useState<string | undefined>(defaultSortKey);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(defaultSortDirection);

  const handleSort = (key: string, direction: 'asc' | 'desc') => {
    setSortKey(key);
    setSortDirection(direction);
    onSort?.(key, direction);
  };

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const column = columns.find((c) => c.key === sortKey);
      if (!column?.sortable) return 0;
      const aVal = column.accessor(a);
      const bVal = column.accessor(b);
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      if (aStr < bStr) return sortDirection === 'asc' ? -1 : 1;
      if (aStr > bStr) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortKey, sortDirection, columns]);

  const displayedData = pagination ? sortedData : sortedData;

  if (loading) {
    return (
      <div className="overflow-x-auto rounded-2xl border border-wellness-200 dark:border-wellness-800 bg-white dark:bg-wellness-900">
        <table className="w-full" role="table">
          <thead>
            <tr className="bg-wellness-50 dark:bg-wellness-800/50 border-b border-wellness-200 dark:border-wellness-700">
              {columns.map((column) => (
                <th key={column.key} className={cn('px-4 py-3 text-left font-medium text-wellness-700 dark:text-wellness-300', column.className)} style={{ width: column.width }}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: loadingRows }).map((_, i) => (
              <tr key={i} className={cn('border-b border-wellness-200 dark:border-wellness-700', striped && i % 2 === 0 && 'bg-wellness-50 dark:bg-wellness-800/30')}>
                {columns.map((column) => (
                  <td key={column.key} className={cn('px-4 py-3', column.className)}>
                    <div className="h-4 w-3/4 bg-wellness-200 dark:bg-wellness-700 rounded animate-pulse" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-wellness-200 dark:border-wellness-800 bg-white dark:bg-wellness-900 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full" role={selection ? 'grid' : 'table'}>
          <thead>
            <tr className="bg-wellness-50 dark:bg-wellness-800/50 border-b border-wellness-200 dark:border-wellness-700">
              {selection && (
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-wellness-300 text-primary-600 focus:ring-primary-500"
                    ref={(el) => {
                      if (el) {
                        el.indeterminate = selection.selectedKeys.length > 0 && displayedData.some((item) => !selection.selectedKeys.includes(keyAccessor(item)));
                      }
                    }}
                    onChange={(e) => {
                      if (e.target.checked) {
                        selection.onSelectionChange(displayedData.map(keyAccessor));
                      } else {
                        selection.onSelectionChange([]);
                      }
                    }}
                    checked={displayedData.length > 0 && displayedData.every((item) => selection.selectedKeys.includes(keyAccessor(item)))}
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {columns.map((column) => (
                <SortableHeader
                  key={column.key}
                  column={column}
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={handleSort}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {displayedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (selection ? 1 : 0)} className="px-4 py-12 text-center text-wellness-500 dark:text-wellness-400">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              displayedData.map((item, rowIndex) => {
                const key = keyAccessor(item);
                const isSelected = selection?.selectedKeys.includes(key);
                return (
                  <tr
                    key={key}
                    className={cn(
                      'border-b border-wellness-200 dark:border-wellness-700 last:border-0 transition-colors',
                      striped && rowIndex % 2 === 0 && 'bg-wellness-50 dark:bg-wellness-800/30',
                      hoverable && 'hover:bg-wellness-100/50 dark:hover:bg-wellness-800/50',
                      isSelected && 'bg-primary-50 dark:bg-primary-900/20',
                      rowClassName?.(item)
                    )}
                  >
                    {selection && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-wellness-300 text-primary-600 focus:ring-primary-500"
                          checked={isSelected}
                          onChange={(e) => {
                            const newSelection = e.target.checked
                              ? [...selection.selectedKeys, key]
                              : selection.selectedKeys.filter((k) => k !== key);
                            selection.onSelectionChange(newSelection);
                          }}
                          aria-label={`Select row ${rowIndex + 1}`}
                        />
                      </td>
                    )}
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          'px-4 py-3 text-sm text-wellness-700 dark:text-wellness-300',
                          column.align === 'center' && 'text-center',
                          column.align === 'right' && 'text-right',
                          column.className
                        )}
                      >
                        {column.accessor(item)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pagination && (
        <div className="px-4 py-3 border-t border-wellness-200 dark:border-wellness-700 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-sm text-wellness-500 dark:text-wellness-400">
            Showing {((pagination.page - 1) * pagination.pageSize) + 1} to {Math.min(pagination.page * pagination.pageSize, pagination.total)} of {pagination.total} results
          </div>
          <div className="flex items-center gap-3">
            <select
              value={pagination.pageSize}
              onChange={(e) => pagination.onPageSizeChange(Number(e.target.value))}
              className="h-8 px-3 text-sm border border-wellness-300 dark:border-wellness-600 rounded-lg bg-white dark:bg-wellness-900 text-wellness-900 dark:text-wellness-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
              aria-label="Rows per page"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size} per page
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <button
                onClick={() => pagination.onPageChange(pagination.page - 1)}
                disabled={pagination.page === 1}
                className="h-8 px-3 text-sm border border-wellness-300 dark:border-wellness-600 rounded-lg bg-white dark:bg-wellness-900 text-wellness-700 dark:text-wellness-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-wellness-100 dark:hover:bg-wellness-800 transition-colors"
                aria-label="Previous page"
              >
                Previous
              </button>
              <span className="text-sm text-wellness-500 dark:text-wellness-400">
                Page {pagination.page} of {Math.ceil(pagination.total / pagination.pageSize)}
              </span>
              <button
                onClick={() => pagination.onPageChange(pagination.page + 1)}
                disabled={pagination.page >= Math.ceil(pagination.total / pagination.pageSize)}
                className="h-8 px-3 text-sm border border-wellness-300 dark:border-wellness-600 rounded-lg bg-white dark:bg-wellness-900 text-wellness-700 dark:text-wellness-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-wellness-100 dark:hover:bg-wellness-800 transition-colors"
                aria-label="Next page"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

Table.displayName = 'Table';