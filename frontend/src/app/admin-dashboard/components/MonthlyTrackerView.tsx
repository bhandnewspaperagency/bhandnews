'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Search, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import type { MonthlyTrackerRow } from '@/lib/mockData';
import type { NewspaperRate } from '@/lib/storage';

export default function MonthlyTrackerView() {
  const [data, setData] = useState<MonthlyTrackerRow[]>([]);
  const [newspapers, setNewspapers] = useState<NewspaperRate[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const perPage = 10;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([apiClient.monthlyTracker.get(), apiClient.newspapers.list()])
      .then(([trackerRes, npRes]) => {
        if (cancelled) return;
        setData(trackerRes.rows);
        setNewspapers(npRes.newspapers.filter((n) => n.isActive));
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(
          err instanceof ApiError ? err.message : 'Failed to load monthly tracker.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleNewspapers = useMemo(() => newspapers.slice(0, 8), [newspapers]);

  const filtered = useMemo(
    () =>
      data.filter(
        (r) =>
          r.hawkerName.toLowerCase().includes(search.toLowerCase()) ||
          String(r.hawkerId).includes(search)
      ),
    [data, search]
  );

  const totalPages = Math.ceil(filtered.length / perPage);
  const paginated = filtered.slice((page - 1) * perPage, page * perPage);

  const columnTotals = visibleNewspapers.map((np) =>
    filtered.reduce((sum, row) => sum + (row.newspapers[np.name] || 0), 0)
  );
  const grandTotalSum = filtered.reduce((sum, row) => sum + row.grandTotal, 0);

  const csvCell = (val: string | number) => {
    const str = String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const handleExportCsv = () => {
    const header = ['ID', 'Hawker Name', ...newspapers.map((n) => n.name), 'Grand Total'];
    const lines = filtered.map((row) => [
      csvCell(row.hawkerId),
      csvCell(row.hawkerName),
      ...newspapers.map((n) => csvCell((row.newspapers[n.name] || 0).toFixed(2))),
      csvCell(row.grandTotal.toFixed(2)),
    ]);
    const csv = [header.map(csvCell).join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly-tracker-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Monthly tracker CSV downloaded.');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-[hsl(210,67%,23%)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Monthly Tracker</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Live SQL newspaper-wise billing totals per hawker
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 border border-[hsl(220,15%,88%)] hover:bg-slate-50 transition-colors"
        >
          <Download size={14} />
          Export CSV
        </button>
      </div>
      <div className="relative max-w-xs">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Search hawker…"
          className="input-field pl-9 text-sm"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <div className="bg-white rounded-xl border border-[hsl(220,15%,88%)] shadow-sm overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(220,15%,88%)] bg-slate-50">
                <th className="table-header text-left sticky left-0 bg-slate-50 z-10 w-10">ID</th>
                <th className="table-header text-left sticky left-10 bg-slate-50 z-10 min-w-[160px]">
                  Hawker Name
                </th>
                {visibleNewspapers.map((np) => (
                  <th
                    key={`mth-col-${np.name}`}
                    className="table-header text-right min-w-[90px] whitespace-nowrap"
                  >
                    {np.name}
                  </th>
                ))}
                <th className="table-header text-right min-w-[100px] bg-[hsl(210,67%,97%)]">
                  Grand Total
                </th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((row, i) => (
                <tr
                  key={`mtr-${row.hawkerId}`}
                  className={`border-b border-[hsl(220,15%,93%)] hover:bg-slate-50/80 transition-colors ${
                    i % 2 === 0 ? '' : 'bg-slate-50/30'
                  }`}
                >
                  <td className="table-cell sticky left-0 bg-inherit z-10">
                    <span className="font-mono text-xs text-slate-500">
                      #{String(row.hawkerId).padStart(2, '0')}
                    </span>
                  </td>
                  <td className="table-cell sticky left-10 bg-inherit z-10 font-semibold text-slate-800 truncate max-w-[160px]">
                    {row.hawkerName}
                  </td>
                  {visibleNewspapers.map((np) => {
                    const val = row.newspapers[np.name] || 0;
                    return (
                      <td
                        key={`mtr-${row.hawkerId}-${np.name}`}
                        className="table-cell text-right tabular-nums"
                      >
                        {val > 0 ? (
                          <span className="text-slate-700">₹{val.toFixed(2)}</span>
                        ) : (
                          <span className="text-slate-200">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="table-cell text-right tabular-nums font-bold text-[hsl(210,67%,23%)] bg-[hsl(210,67%,98%)]">
                    ₹{row.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[hsl(210,67%,23%)] text-white font-bold">
                <td className="px-4 py-3 sticky left-0 bg-[hsl(210,67%,23%)] z-10 text-xs"></td>
                <td className="px-4 py-3 sticky left-10 bg-[hsl(210,67%,23%)] z-10 text-xs uppercase tracking-wide">
                  Column Totals
                </td>
                {columnTotals.map((total, i) => (
                  <td key={`col-total-${i}`} className="px-4 py-3 text-right tabular-nums text-xs">
                    ₹{total.toFixed(0)}
                  </td>
                ))}
                <td className="px-4 py-3 text-right tabular-nums">
                  ₹{grandTotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-[hsl(220,15%,88%)] flex items-center justify-between">
          <p className="text-xs text-slate-500">
            {filtered.length} hawkers · Showing {Math.min((page - 1) * perPage + 1, filtered.length)}–
            {Math.min(page * perPage, filtered.length)}
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="w-8 h-8 rounded-lg border border-[hsl(220,15%,88%)] bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs text-slate-600 px-2">
              Page {page} of {Math.max(1, totalPages)}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages || totalPages === 0}
              className="w-8 h-8 rounded-lg border border-[hsl(220,15%,88%)] bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
