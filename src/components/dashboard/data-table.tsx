"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  AlignJustify,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  MoreVertical,
  Search,
  X,
} from "lucide-react";

export interface DataTableChipFilter {
  label: string;
  value: string;
  options: Array<{ value: string; label: string; count?: number }>;
  onChange: (next: string) => void;
}

export interface DataTableRowAction {
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
}

export interface DataTableProps<TData> {
  caption: string;
  id?: string;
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
  chipFilters?: DataTableChipFilter[];
  activeFilterSummary?: React.ReactNode;
  onRowClick?: (row: TData) => void;
  renderMobileCard: (row: TData) => React.ReactNode;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  emptyIcon?: React.ReactNode;
  initialSorting?: SortingState;
  defaultPageSize?: number;
  totalCount?: number;
  isLoading?: boolean;
  enableColumnVisibility?: boolean;
  enableDensityToggle?: boolean;
}

function DataTableMenuButton({
  menuLabel,
  triggerAriaLabel,
  triggerTitle,
  triggerIcon,
  children,
}: {
  menuLabel: string;
  triggerAriaLabel: string;
  triggerTitle?: string;
  triggerIcon: React.ReactNode;
  children: (closeMenu: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({
    position: "fixed",
    visibility: "hidden",
  });

  // Posição calculada em relação à viewport e renderizada em portal no body:
  // nunca é recortada por `overflow` de card/tabela nem cria rolagem interna.
  const positionMenu = () => {
    const anchor = triggerRef.current;
    const menu = menuRef.current;
    if (!anchor || !menu) return;
    const anchorRect = anchor.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const width = Math.min(menuRect.width || 264, vw - 16);
    const height = Math.min(menuRect.height || 200, vh - 16);
    const left = Math.min(Math.max(8, anchorRect.right - width), Math.max(8, vw - width - 8));
    const fitsBelow = anchorRect.bottom + gap + height <= vh - 8;
    const fitsAbove = anchorRect.top - gap - height >= 8;
    const top =
      anchorRect.bottom < 0 || anchorRect.top > vh
        ? Math.max(8, vh - height - 8)
        : fitsBelow
          ? anchorRect.bottom + gap
          : fitsAbove
            ? anchorRect.top - gap - height
            : Math.max(8, Math.min(anchorRect.bottom + gap, vh - height - 8));
    setPanelStyle({ position: "fixed", left, top, visibility: "visible" });
  };

  useLayoutEffect(() => {
    if (!open) return;
    positionMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const focusFrame = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLElement>(
        '[role="menuitem"], [role="menuitemcheckbox"]'
      );
      firstItem?.focus({ preventScroll: true });
    });
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key === "Tab") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>(
          '[role="menuitem"], [role="menuitemcheckbox"]'
        ) ?? []
      );
      if (items.length === 0) return;
      event.preventDefault();
      const currentIndex = items.findIndex((item) => item === document.activeElement);
      let nextIndex = 0;
      if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % items.length;
      else if (event.key === "ArrowUp") {
        nextIndex = (currentIndex - 1 + items.length) % items.length;
      } else if (event.key === "End") nextIndex = items.length - 1;
      items[nextIndex]?.focus();
    };
    const onViewportChange = () => {
      const anchor = triggerRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      positionMenu();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="button-icon"
        aria-label={triggerAriaLabel}
        title={triggerTitle ?? triggerAriaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (open) {
            setOpen(false);
            return;
          }
          setPanelStyle({ position: "fixed", visibility: "hidden" });
          setOpen(true);
        }}
      >
        {triggerIcon}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              className="data-table-menu-panel data-table-menu-floating"
              role="menu"
              aria-label={menuLabel}
              style={panelStyle}
            >
              {children(() => setOpen(false))}
            </div>,
            document.body
          )
        : null}
    </>
  );
}

export function DataTableRowActions({
  label,
  actions,
}: {
  label: string;
  actions: DataTableRowAction[];
}) {
  return (
    <div className="data-table-menu-wrap">
      <DataTableMenuButton
        menuLabel={label}
        triggerAriaLabel={label}
        triggerTitle={label}
        triggerIcon={<MoreVertical className="site-icon-sm" aria-hidden="true" focusable="false" />}
      >
        {(closeMenu) =>
          actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className="data-table-menu-item"
              onClick={(event) => {
                event.stopPropagation();
                closeMenu();
                action.onSelect();
              }}
            >
              {action.icon}
              <span>{action.label}</span>
            </button>
          ))
        }
      </DataTableMenuButton>
    </div>
  );
}

function getPageWindow(current: number, total: number): number[] {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index);
  const start = Math.max(0, Math.min(current - 2, total - 5));
  return Array.from({ length: 5 }, (_, index) => start + index);
}

export function DataTable<TData>({
  caption,
  id,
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
  chipFilters,
  activeFilterSummary,
  onRowClick,
  renderMobileCard,
  emptyTitle,
  emptyDescription,
  emptyAction,
  emptyIcon,
  initialSorting = [],
  defaultPageSize = 10,
  totalCount,
  isLoading = false,
  enableColumnVisibility = true,
  enableDensityToggle = true,
}: DataTableProps<TData>) {
  // IDs determinísticos (sem `useId`) para que SSR e hidratação coincidam sempre.
  const slugSource =
    (id ?? caption ?? "tabela")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 48) || "tabela";
  const baseId = `data-table-${slugSource}`;
  const searchInputId = `${baseId}-busca`;
  const pageSizeSelectId = `${baseId}-tamanho`;
  const mobileSortId = `${baseId}-ordenar`;
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [dense, setDense] = useState(false);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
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
  const total = typeof totalCount === "number" ? totalCount : data.length;
  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const pageCount = Math.max(1, table.getPageCount());
  const pageWindow = getPageWindow(pageIndex, pageCount);
  const startIndex = rows.length === 0 ? 0 : pageIndex * pageSize + 1;
  const endIndex = rows.length === 0 ? 0 : pageIndex * pageSize + rows.length;
  const sortableColumns = table.getAllLeafColumns().filter((col) => col.getCanSort());
  const hideableColumns = table.getAllLeafColumns().filter((col) => col.getCanHide());
  const currentSort = sorting[0];

  const hasHeader =
    Boolean(title) ||
    Boolean(subtitle) ||
    Boolean(headerActions) ||
    Boolean(onSearchChange) ||
    Boolean(filterControls) ||
    Boolean(chipFilters && chipFilters.length > 0) ||
    Boolean(activeFilterSummary);

  const isInteractiveTarget = (event: React.SyntheticEvent) => {
    const target = event.target as HTMLElement | null;
    return Boolean(
      target?.closest("button, a, input, select, textarea, label, [role='region'], [role='menu']")
    );
  };

  const cardClassName = dense ? "data-table-card data-table-density-compact" : "data-table-card";

  return (
    <section className={cardClassName} aria-label={title ?? caption} aria-busy={isLoading || undefined}>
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
            <div
              className="data-table-toolbar"
              role="region"
              aria-label={`Filtros de ${title ?? caption}`}
            >
              <div className="data-table-toolbar-filters">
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
                      onChange={(event) => {
                        onSearchChange(event.target.value);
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

              <div className="data-table-toolbar-controls">
                {enableDensityToggle && (
                  <button
                    type="button"
                    className="button-icon"
                    aria-label={dense ? "Usar densidade confortável" : "Usar densidade compacta"}
                    title={dense ? "Densidade confortável" : "Densidade compacta"}
                    aria-pressed={dense}
                    onClick={() => setDense((prev) => !prev)}
                  >
                    <AlignJustify className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </button>
                )}


                {enableColumnVisibility && hideableColumns.length > 1 && (
                  <div className="data-table-menu-wrap">
                    <DataTableMenuButton
                      menuLabel="Colunas visíveis"
                      triggerAriaLabel="Escolher colunas visíveis"
                      triggerTitle="Colunas visíveis"
                      triggerIcon={
                        <Columns3 className="site-icon-sm" aria-hidden="true" focusable="false" />
                      }
                    >
                      {(closeMenu) => (
                        <>
                          <span className="data-table-menu-heading">Colunas visíveis</span>
                          {hideableColumns.map((column) => {
                            const visible = column.getIsVisible();
                            const label =
                              typeof column.columnDef.header === "string"
                                ? column.columnDef.header
                                : column.id;
                            return (
                              <button
                                key={column.id}
                                type="button"
                                role="menuitemcheckbox"
                                aria-checked={visible}
                                className="data-table-menu-item"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  column.toggleVisibility(!visible);
                                }}
                              >
                                <span
                                  className={
                                    visible
                                      ? "data-table-menu-check data-table-menu-check-on"
                                      : "data-table-menu-check"
                                  }
                                  aria-hidden="true"
                                >
                                  {visible && <Check className="site-icon-sm" focusable="false" />}
                                </span>
                                <span>{label}</span>
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            role="menuitem"
                            className="data-table-menu-item"
                            onClick={() => {
                              table.resetColumnVisibility();
                              closeMenu();
                            }}
                          >
                            Restaurar colunas
                          </button>
                        </>
                      )}
                    </DataTableMenuButton>
                  </div>
                )}
              </div>
            </div>
          )}

          {chipFilters && chipFilters.length > 0 && (
            <div
              className="panel-chip-row data-table-chip-row"
              role="group"
              aria-label={`Filtros rápidos de ${title ?? caption}`}
            >
              {chipFilters.flatMap((filter) =>
                filter.options.map((option) => (
                  <button
                    key={`${filter.label}-${option.value}`}
                    type="button"
                    className="panel-chip"
                    aria-pressed={filter.value === option.value}
                    onClick={() => {
                      filter.onChange(option.value);
                      table.setPageIndex(0);
                    }}
                  >
                    <span>{option.label}</span>
                    {typeof option.count === "number" && (
                      <span className="panel-chip-count">{option.count}</span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}

          {activeFilterSummary && <div className="data-table-result-bar">{activeFilterSummary}</div>}
        </div>
      )}


      {isLoading ? (
        <div role="status" aria-live="polite" aria-label="Carregando registros">
          {[0, 1, 2].map((rowIndex) => (
            <div key={rowIndex} className="data-table-skeleton-row">
              <span className="data-table-skeleton data-table-skeleton-w80" />
              <span className="data-table-skeleton data-table-skeleton-w60" />
              <span className="data-table-skeleton data-table-skeleton-w40" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="data-table-empty panel-empty" role="status">
          {emptyIcon && (
            <span className="panel-empty-icon" aria-hidden="true">
              {emptyIcon}
            </span>
          )}
          <strong className="panel-empty-title">{emptyTitle}</strong>
          {emptyDescription && (
            <p className="muted" style={{ maxWidth: "52ch" }}>
              {emptyDescription}
            </p>
          )}
          {emptyAction && <div style={{ marginTop: "var(--space-2)" }}>{emptyAction}</div>}
        </div>
      ) : (
        <>
          <div className="data-table-result-bar" aria-live="polite">
            <span>
              Mostrando <strong>{startIndex}</strong>–<strong>{endIndex}</strong> de{" "}
              <strong>{total}</strong> registro(s)
            </span>
            {Boolean(searchValue) && <span>Busca ativa: “{searchValue}”</span>}
          </div>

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
                                <ArrowUp
                                  className="site-icon-sm"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              ) : sorted === "desc" ? (
                                <ArrowDown
                                  className="site-icon-sm"
                                  aria-hidden="true"
                                  focusable="false"
                                />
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
                      onRowClick ? "data-table-tr data-table-tr-clickable" : "data-table-tr"
                    }
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={
                      onRowClick
                        ? (event) => {
                            if (isInteractiveTarget(event)) return;
                            onRowClick(row.original);
                          }
                        : undefined
                    }
                    onKeyDown={
                      onRowClick
                        ? (event) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            if (isInteractiveTarget(event)) return;
                            event.preventDefault();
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
            {sortableColumns.length > 0 && (
              <div className="data-table-mobile-toolbar">
                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor={mobileSortId} className="field-label">
                    Ordenar por
                  </label>
                  <select
                    id={mobileSortId}
                    className="field-select"
                    value={currentSort?.id ?? ""}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      if (!nextId) {
                        setSorting([]);
                        return;
                      }
                      setSorting([{ id: nextId, desc: currentSort?.desc ?? false }]);
                    }}
                  >
                    <option value="">Padrão</option>
                    {sortableColumns.map((column) => (
                      <option key={column.id} value={column.id}>
                        {typeof column.columnDef.header === "string"
                          ? column.columnDef.header
                          : column.id}
                      </option>
                    ))}
                  </select>
                </div>
                {currentSort && (
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    onClick={() =>
                      setSorting([{ id: currentSort.id, desc: !currentSort.desc }])
                    }
                  >
                    {currentSort.desc ? "Ordem decrescente" : "Ordem crescente"}
                  </button>
                )}
              </div>
            )}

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
                        if (isInteractiveTarget(event)) return;
                        onRowClick(row.original);
                      }
                    : undefined
                }
              >
                {renderMobileCard(row.original)}
              </article>
            ))}
          </div>


          {pageCount > 1 && (
            <div className="data-table-pagination">
              <span className="data-table-page-info">
                Página <strong>{pageIndex + 1}</strong> de <strong>{pageCount}</strong> •{" "}
                {total} registro(s)
              </span>

              <div className="data-table-page-controls">
                <label htmlFor={pageSizeSelectId} className="sr-only">
                  Itens por página
                </label>
                <select
                  id={pageSizeSelectId}
                  value={pageSize}
                  onChange={(event) => table.setPageSize(Number(event.target.value))}
                  className="field-select"
                  style={{
                    width: "auto",
                    minHeight: "var(--touch-target-min)",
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

                <div className="data-table-page-numbers">
                  <button
                    type="button"
                    className="button-icon"
                    onClick={() => table.setPageIndex(0)}
                    disabled={!table.getCanPreviousPage()}
                    aria-label="Primeira página"
                  >
                    <ChevronsLeft className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </button>
                  <button
                    type="button"
                    className="button-icon"
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </button>
                  {pageWindow.map((pageNumber) => (
                    <button
                      key={pageNumber}
                      type="button"
                      className="data-table-page-btn"
                      aria-current={pageNumber === pageIndex ? "page" : undefined}
                      aria-label={`Página ${pageNumber + 1}`}
                      onClick={() => table.setPageIndex(pageNumber)}
                    >
                      {pageNumber + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="button-icon"
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                    aria-label="Próxima página"
                  >
                    <ChevronRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </button>
                  <button
                    type="button"
                    className="button-icon"
                    onClick={() => table.setPageIndex(pageCount - 1)}
                    disabled={!table.getCanNextPage()}
                    aria-label="Última página"
                  >
                    <ChevronsRight className="site-icon-sm" aria-hidden="true" focusable="false" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

