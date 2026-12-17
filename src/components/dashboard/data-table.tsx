"use client";

import React, { useId, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";

export interface DataTableProps<TData> {
  caption: string;
  title?: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  data: TData[];
  columns: Array<ColumnDef<TData, unknown>>;
  getRowId?: (originalRow: TData, index: number) => string;
  searchValue?: string;
  onSearchChange?: (next: string) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  filterControls?: React.ReactNode;
  activeFilterSummary?: React.ReactNode;
  onRowClick?: (row: TData) => void;
  renderMobileCard: (row: TData) => React.ReactNode;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  initialSorting?: SortingState;
  defaultPageSize?: number;
}

export function DataTable<TData>({
  caption,
  title,
  subtitle,
  headerActions,
  data,
  columns,
  getRowId,
  searchValue,
  onSearchChange,
  searchLabel = "Buscar registros",
  searchPlaceholder = "Filtrar por texto...",
  filterControls,
  activeFilterSummary,
  onRowClick,
  renderMobileCard,
  emptyTitle,
  emptyDescription,
  emptyAction,
  initialSorting = [],
  defaultPageSize = 10,
}: DataTableProps<TData>) {
  const searchInputId = useId();
  const pageSizeSelectId = useId();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: defaultPageSize,
      },
    },
  });

  const rows = table.getRowModel().rows;
  const totalCount = data.length;
  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const pageCount = table.getPageCount();
  const hasHeader =
    Boolean(title) ||
    Boolean(subtitle) ||
    Boolean(headerActions) ||
    Boolean(onSearchChange) ||
    Boolean(filterControls) ||
    Boolean(activeFilterSummary);

  return (
    <section className="data-table-card" aria-label={title ?? caption}>
      {hasHeader && (
        <div className="data-table-header">
          {(title || subtitle || headerActions) && (
            <div className="data-table-title-row">
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
                {title && <h2 style={{ fontSize: "var(--text-lg)" }}>{title}</h2>}
                {subtitle && <p className="muted">{subtitle}</p>}
              </div>
              {headerActions && <div className="action-cluster">{headerActions}</div>}
            </div>
          )}

          {(onSearchChange || filterControls) && (
            <div className="data-table-toolbar" role="region" aria-label={`Filtros de ${title ?? caption}`}>
              {onSearchChange && (
                <div className="data-table-search">
                  <label htmlFor={searchInputId} className="sr-only">
                    {searchLabel}
                  </label>
                  <Search
                    className="site-icon-sm data-table-search-icon"
                    aria-hidden="true"
                    focusable="false"
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchValue ?? ""}
                    onChange={(e) => {
                      onSearchChange(e.target.value);
                      table.setPageIndex(0);
                    }}
                    placeholder={searchPlaceholder}
                    className="data-table-search-input"
                  />
                  {Boolean(searchValue) && (
                    <button
                      type="button"
                      className="data-table-search-clear"
                      onClick={() => {
                        onSearchChange("");
                        table.setPageIndex(0);
                      }}
                      aria-label="Limpar busca"
                    >
                      <X className="site-icon-sm" aria-hidden="true" focusable="false" />
                    </button>
                  )}
                </div>
              )}

              {filterControls && <div className="data-table-filters">{filterControls}</div>}
            </div>
          )}

          {activeFilterSummary && <div>{activeFilterSummary}</div>}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="data-table-empty" role="status">
          <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-md)" }}>
            {emptyTitle}
          </strong>
          {emptyDescription && (
            <p className="muted" style={{ maxWidth: "52ch" }}>
              {emptyDescription}
            </p>
          )}
          {emptyAction && <div style={{ marginTop: "var(--space-2)" }}>{emptyAction}</div>}
        </div>
      ) : (
        <>
          <div className="data-table-scroll">
            <table className="data-table">
              <caption className="sr-only">{caption}</caption>
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      const ariaSort = canSort
                        ? sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : "none"
                        : undefined;
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={ariaSort}
                          className="data-table-th"
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              className="data-table-sort-btn"
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              <span>
                                {flexRender(
                                  header.column.columnDef.header,
                                  header.getContext()
                                )}
                              </span>
                              {sorted === "asc" ? (
                                <ArrowUp className="site-icon-sm" aria-hidden="true" focusable="false" />
                              ) : sorted === "desc" ? (
                                <ArrowDown className="site-icon-sm" aria-hidden="true" focusable="false" />
                              ) : (
                                <ArrowUpDown
                                  className="site-icon-sm"
                                  style={{ opacity: 0.45 }}
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              )}
                            </button>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={
                      onRowClick
                        ? "data-table-tr data-table-tr-clickable"
                        : "data-table-tr"
                    }
                    onClick={
                      onRowClick
                        ? (event) => {
                            const target = event.target as HTMLElement | null;
                            if (
                              target?.closest(
                                "button, a, input, select, textarea, label, [role='region']"
                              )
                            ) {
                              return;
                            }
                            onRowClick(row.original);
                          }
                        : undefined
                    }
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="data-table-td">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="data-table-mobile-list">
            {rows.map((row) => (
              <article
                key={row.id}
                className={
                  onRowClick
                    ? "data-table-mobile-card data-table-mobile-card-clickable"
                    : "data-table-mobile-card"
                }
                onClick={
                  onRowClick
                    ? (event) => {
                        const target = event.target as HTMLElement | null;
                        if (
                          target?.closest(
                            "button, a, input, select, textarea, label, [role='region']"
                          )
                        ) {
                          return;
                        }
                        onRowClick(row.original);
                      }
                    : undefined
                }
              >
                {renderMobileCard(row.original)}
              </article>
            ))}
          </div>

          {totalCount > defaultPageSize && (
            <div className="data-table-pagination">
              <span className="data-table-page-info">
                Página <strong>{pageIndex + 1}</strong> de <strong>{Math.max(1, pageCount)}</strong>{" "}
                • {totalCount} registro(s)
              </span>

              <div className="data-table-page-controls">
                <label htmlFor={pageSizeSelectId} className="sr-only">
                  Itens por página
                </label>
                <select
                  id={pageSizeSelectId}
                  value={pageSize}
                  onChange={(e) => table.setPageSize(Number(e.target.value))}
                  className="field-select"
                  style={{
                    width: "auto",
                    minHeight: "38px",
                    padding: "6px 12px",
                    fontSize: "var(--text-sm)",
                  }}
                >
                  {[10, 25, 50].map((size) => (
                    <option key={size} value={size}>
                      {size} / pág.
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="button-icon"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="site-icon-sm" aria-hidden="true" focusable="false" />
                </button>
                <button
                  type="button"
                  className="button-icon"
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                  aria-label="Próxima página"
                >
                  <ChevronRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
