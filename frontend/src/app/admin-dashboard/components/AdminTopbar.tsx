'use client';

import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Bell, Search, Printer, Users, FileText, AlertTriangle, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import type { DailyBillingRecord, Hawker } from '@/lib/mockData';

const SECTION_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  billing: 'Daily Billing Entry',
  hawkers: 'Hawker Registry',
  monthly: 'Monthly Tracker',
  reports: 'Reports & Analytics',
  settings: 'Settings',
};

interface AdminTopbarProps {
  activeSection: string;
  onNavigate?: (section: string) => void;
}

export default function AdminTopbar({ activeSection, onNavigate }: AdminTopbarProps) {
  const [syncing, setSyncing] = useState(false);
  const [dateStr, setDateStr] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [hawkers, setHawkers] = useState<Hawker[]>([]);
  const [bills, setBills] = useState<DailyBillingRecord[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = new Date();
    setDateStr(
      d.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    );
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const ensureTopbarData = async () => {
    if (dataLoaded) return;
    try {
      const [hRes, bRes] = await Promise.all([
        apiClient.hawkers.list(),
        apiClient.billing.list(),
      ]);
      setHawkers(hRes.hawkers);
      setBills(bRes.bills);
      setDataLoaded(true);
    } catch {
      // Silently ignore; user will see errors on main views
    }
  };

  useEffect(() => {
    ensureTopbarData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = searchQuery.trim().toLowerCase();
  const matchedHawkers = q
    ? hawkers
        .filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            String(h.id).includes(q) ||
            h.contact.includes(q) ||
            h.area.toLowerCase().includes(q)
        )
        .slice(0, 5)
    : [];
  const matchedBills = q
    ? bills
        .filter(
          (b) =>
            b.id.toLowerCase().includes(q) ||
            b.hawkerName.toLowerCase().includes(q) ||
            b.date.includes(q)
        )
        .slice(0, 4)
    : [];

  const pendingPayments = bills.filter((b) => b.paymentStatus !== 'Paid');
  const unsentWhatsapp = bills.filter((b) => !b.whatsappSent);
  const notifCount = pendingPayments.length + unsentWhatsapp.length;

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await apiClient.googleSheets.sync();
      toast.success(
        `Google Sheets synced — ${res.updatedCounts?.hawkers ?? 0} hawkers & ${res.updatedCounts?.bills ?? 0} bills updated.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        toast.warning(err.message, {
          duration: 6000,
        });
      } else {
        toast.error(err instanceof ApiError ? err.message : 'Google Sheets sync failed.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handlePrint = () => {
    toast.info('Opening print preview…');
    window.print();
  };

  return (
    <header
      suppressHydrationWarning
      className="bg-white border-b border-[hsl(220,15%,88%)] px-6 py-3 flex items-center justify-between gap-4 flex-shrink-0"
    >
      <div>
        <h1 className="text-lg font-semibold text-slate-900">
          {SECTION_LABELS[activeSection] || 'Dashboard'}
        </h1>
        <p className="text-xs text-slate-400">{dateStr}</p>
      </div>

      <div className="flex items-center gap-2">
        {/* Live Search */}
        <div ref={searchRef} className="relative hidden md:block">
          <div className="flex items-center gap-2 bg-slate-100 rounded-lg px-3 py-2 w-48 lg:w-64">
            <Search size={14} className="text-slate-400 flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                setSearchOpen(true);
                ensureTopbarData();
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search hawkers, bills…"
              className="bg-transparent text-sm text-slate-700 placeholder:text-slate-400 outline-none w-full"
            />
          </div>

          {searchOpen && q.length > 0 && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-[hsl(220,15%,88%)] rounded-xl shadow-xl z-50 overflow-hidden">
              {matchedHawkers.length === 0 && matchedBills.length === 0 ? (
                <p className="px-4 py-4 text-xs text-slate-400 text-center">
                  No matching hawkers or bills found.
                </p>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {matchedHawkers.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <Users size={11} /> Hawkers
                      </p>
                      {matchedHawkers.map((h) => (
                        <button
                          key={`sr-h-${h.id}`}
                          type="button"
                          onClick={() => {
                            onNavigate?.('hawkers');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              #{h.id} {h.name}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {h.area} · {h.contact}
                            </p>
                          </div>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {h.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedBills.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <FileText size={11} /> Bills
                      </p>
                      {matchedBills.map((b) => (
                        <button
                          key={`sr-b-${b.id}`}
                          type="button"
                          onClick={() => {
                            onNavigate?.('reports');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {b.hawkerName}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono">{b.date}</p>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-[hsl(210,67%,23%)]">
                            ₹{b.totalBill.toFixed(2)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sync */}
        <button
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 border border-[hsl(220,15%,88%)] hover:bg-slate-50 transition-colors disabled:opacity-50"
          title="Sync with Google Sheets"
        >
          <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">{syncing ? 'Syncing…' : 'Sync Sheets'}</span>
        </button>

        {/* Print */}
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 border border-[hsl(220,15%,88%)] hover:bg-slate-50 transition-colors"
          title="Print current view"
        >
          <Printer size={14} />
          <span className="hidden sm:inline">Print</span>
        </button>

        {/* Live Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              ensureTopbarData();
            }}
            className="relative w-9 h-9 rounded-lg border border-[hsl(220,15%,88%)] flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
            title="Alerts & Notifications"
          >
            <Bell size={16} />
            {notifCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {notifCount > 9 ? '9+' : notifCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-[hsl(220,15%,88%)] rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-[hsl(220,15%,88%)] flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-800">Alerts & Notifications</p>
                <span className="text-[11px] text-slate-400">{notifCount} pending</span>
              </div>
              <div className="p-3 space-y-2 max-h-72 overflow-y-auto">
                {pendingPayments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate?.('reports');
                      setNotifOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-amber-50 hover:bg-amber-100/70 transition-colors flex items-start gap-2.5"
                  >
                    <AlertTriangle size={15} className="text-amber-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-amber-900">
                        {pendingPayments.length} unpaid / partial bills
                      </p>
                      <p className="text-[11px] text-amber-700">
                        View payment breakdown in Reports
                      </p>
                    </div>
                  </button>
                )}
                {unsentWhatsapp.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate?.('billing');
                      setNotifOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-blue-50 hover:bg-blue-100/70 transition-colors flex items-start gap-2.5"
                  >
                    <MessageSquare size={15} className="text-[hsl(210,67%,23%)] mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        {unsentWhatsapp.length} bills pending WhatsApp
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Open Daily Billing to dispatch
                      </p>
                    </div>
                  </button>
                )}
                {notifCount === 0 && (
                  <p className="text-xs text-slate-400 text-center py-4">
                    All caught up! No pending alerts.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Avatar */}
        <div className="w-9 h-9 rounded-lg bg-[hsl(210,67%,23%)] flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
          AD
        </div>
      </div>
    </header>
  );
}
