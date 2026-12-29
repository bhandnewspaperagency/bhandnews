'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Newspaper,
  Bell,
  Database,
  Shield,
  Save,
  RotateCcw,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, apiClient, ApiError } from '@/lib/api-client';
import { DEFAULT_SETTINGS, NEWSPAPERS } from '@/lib/storage';
import type { AgencySettings, NewspaperRate } from '@/lib/storage';

type SettingsTab = 'agency' | 'rates' | 'integrations' | 'security' | 'data';

const TABS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: 'agency', label: 'Agency Profile', icon: <Building2 size={14} /> },
  { id: 'rates', label: 'Newspaper Rates', icon: <Newspaper size={14} /> },
  { id: 'integrations', label: 'Integrations & Alerts', icon: <Bell size={14} /> },
  { id: 'security', label: 'Security', icon: <Shield size={14} /> },
  { id: 'data', label: 'Database & Backup', icon: <Database size={14} /> },
];

export default function SettingsView() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('agency');
  const [settings, setSettings] = useState<AgencySettings>(DEFAULT_SETTINGS);
  const [rates, setRates] = useState<NewspaperRate[]>([]);
  const [newPaperName, setNewPaperName] = useState('');
  const [newPaperRate, setNewPaperRate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({ hawkers: 0, bills: 0, papers: 0 });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiClient.settings.get(),
      apiClient.newspapers.list(),
      apiClient.reports.summary(),
    ])
      .then(([settingsRes, npRes, summaryRes]) => {
        if (cancelled) return;
        const activePapers = npRes.newspapers.filter((n) => n.isActive);
        setSettings(settingsRes.settings);
        setRates(activePapers.map((n) => ({ name: n.name, rate: n.rate })));
        setStats({
          hawkers: summaryRes.kpis.activeHawkers + summaryRes.kpis.inactiveHawkers,
          bills: summaryRes.kpis.allTimeBills,
          papers: activePapers.length,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(err instanceof ApiError ? err.message : 'Failed to load settings.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const { settings: updated } = await apiClient.settings.update(settings);
      setSettings(updated);
      toast.success('Settings saved to Neon PostgreSQL.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRateChange = (index: number, value: string) => {
    const parsed = parseFloat(value);
    setRates((prev) =>
      prev.map((item, i) => (i === index ? { ...item, rate: Number.isNaN(parsed) ? 0 : parsed } : item))
    );
  };

  const handleAddPaper = async () => {
    const trimmed = newPaperName.trim();
    const parsedRate = parseFloat(newPaperRate);
    if (!trimmed) {
      toast.error('Please enter a newspaper name.');
      return;
    }
    if (Number.isNaN(parsedRate) || parsedRate <= 0) {
      toast.error('Please enter a valid positive rate.');
      return;
    }
    if (rates.some((r) => r.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('That newspaper already exists.');
      return;
    }

    const updatedList = [...rates, { name: trimmed, rate: parsedRate }];
    setSaving(true);
    try {
      const { newspapers } = await apiClient.newspapers.syncRates(updatedList);
      const active = newspapers.filter((n) => n.isActive);
      setRates(active.map((n) => ({ name: n.name, rate: n.rate })));
      setStats((s) => ({ ...s, papers: active.length }));
      setNewPaperName('');
      setNewPaperRate('');
      toast.success(`Added ${trimmed} at ₹${parsedRate.toFixed(2)}.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to add newspaper.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePaper = (name: string) => {
    setRates((prev) => prev.filter((r) => r.name !== name));
    toast.info(`Removed ${name}. Click "Save Rate Changes" to persist.`);
  };

  const handleSaveRates = async () => {
    if (rates.length === 0) {
      toast.error('Keep at least one newspaper.');
      return;
    }
    setSaving(true);
    try {
      const { newspapers } = await apiClient.newspapers.syncRates(rates);
      const active = newspapers.filter((n) => n.isActive);
      setRates(active.map((n) => ({ name: n.name, rate: n.rate })));
      setStats((s) => ({ ...s, papers: active.length }));
      toast.success('Newspaper rates saved to Neon PostgreSQL.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save newspaper rates.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetRates = async () => {
    setSaving(true);
    try {
      const defaults = NEWSPAPERS.map((n) => ({ name: n.name, rate: n.rate }));
      const { newspapers } = await apiClient.newspapers.syncRates(defaults);
      const active = newspapers.filter((n) => n.isActive);
      setRates(active.map((n) => ({ name: n.name, rate: n.rate })));
      setStats((s) => ({ ...s, papers: active.length }));
      toast.success('Newspaper rates reset to defaults.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to reset rates.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/export`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Backup download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bhandnews-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Neon PostgreSQL backup JSON downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to download backup.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated. Other active sessions were signed out.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update password.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-[hsl(210,67%,23%)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Settings</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage agency profile, newspaper rates, integrations, and database backups
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-800 text-xs font-medium">
          <CheckCircle2 size={13} />
          Synced with Neon PostgreSQL
        </div>
      </div>

      {/* Tabs Card */}
      <div className="bg-white rounded-xl border border-[hsl(220,15%,88%)] shadow-sm overflow-hidden">
        <div className="flex overflow-x-auto border-b border-[hsl(220,15%,88%)] px-4">
          {TABS.map((tab) => (
            <button
              key={`stab-${tab.id}`}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3.5 text-sm whitespace-nowrap transition-colors ${
                activeTab === tab.id ? 'tab-active' : 'tab-inactive'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {/* Agency Profile */}
          {activeTab === 'agency' && (
            <form onSubmit={handleSaveSettings} className="space-y-5 max-w-3xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label-text" htmlFor="agency-name">Agency Name</label>
                  <input
                    id="agency-name"
                    type="text"
                    className="input-field"
                    value={settings.agencyName}
                    onChange={(e) => setSettings({ ...settings, agencyName: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="owner-name">Owner / Manager Name</label>
                  <input
                    id="owner-name"
                    type="text"
                    className="input-field"
                    value={settings.ownerName}
                    onChange={(e) => setSettings({ ...settings, ownerName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="agency-phone">Contact Phone</label>
                  <input
                    id="agency-phone"
                    type="text"
                    className="input-field"
                    value={settings.phone}
                    onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="agency-email">Email Address</label>
                  <input
                    id="agency-email"
                    type="email"
                    className="input-field"
                    value={settings.email}
                    onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="agency-city">City / Region</label>
                  <input
                    id="agency-city"
                    type="text"
                    className="input-field"
                    value={settings.city}
                    onChange={(e) => setSettings({ ...settings, city: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="default-payment">Default Payment Mode</label>
                  <select
                    id="default-payment"
                    className="input-field"
                    value={settings.defaultPaymentType}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        defaultPaymentType: e.target.value as AgencySettings['defaultPaymentType'],
                      })
                    }
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Credit">Credit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label-text" htmlFor="agency-address">Office Address</label>
                <textarea
                  id="agency-address"
                  rows={2}
                  className="input-field"
                  value={settings.address}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                />
              </div>

              <div className="flex justify-end pt-2 border-t border-[hsl(220,15%,88%)]">
                <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
                  <Save size={15} />
                  {saving ? 'Saving…' : 'Save Agency Profile'}
                </button>
              </div>
            </form>
          )}

          {/* Newspaper Rates */}
          {activeTab === 'rates' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl bg-slate-50 border border-[hsl(220,15%,88%)]">
                <div className="flex-1 min-w-[180px]">
                  <label className="label-text" htmlFor="new-paper-name">Add Newspaper</label>
                  <input
                    id="new-paper-name"
                    type="text"
                    className="input-field"
                    placeholder="e.g. Loksatta"
                    value={newPaperName}
                    onChange={(e) => setNewPaperName(e.target.value)}
                  />
                </div>
                <div className="w-36">
                  <label className="label-text" htmlFor="new-paper-rate">Rate (₹)</label>
                  <input
                    id="new-paper-rate"
                    type="number"
                    step="0.1"
                    min="0"
                    className="input-field font-mono"
                    placeholder="4.00"
                    value={newPaperRate}
                    onChange={(e) => setNewPaperRate(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddPaper}
                  disabled={saving}
                  className="btn-primary flex items-center gap-1.5 h-[38px]"
                >
                  <Plus size={15} />
                  Add
                </button>
              </div>

              <div className="overflow-x-auto border border-[hsl(220,15%,88%)] rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr>
                      <th className="table-header w-14">#</th>
                      <th className="table-header">Newspaper Title</th>
                      <th className="table-header w-40">Rate (₹ / Copy)</th>
                      <th className="table-header w-20 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[hsl(220,15%,92%)]">
                    {rates.map((paper, idx) => (
                      <tr key={paper.name} className="hover:bg-slate-50/70">
                        <td className="table-cell font-mono text-slate-400">{idx + 1}</td>
                        <td className="table-cell font-medium text-slate-800">{paper.name}</td>
                        <td className="table-cell">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            className="input-field font-mono w-28 py-1.5"
                            value={paper.rate}
                            onChange={(e) => handleRateChange(idx, e.target.value)}
                          />
                        </td>
                        <td className="table-cell text-right">
                          <button
                            type="button"
                            onClick={() => handleRemovePaper(paper.name)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title={`Remove ${paper.name}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleResetRates}
                  disabled={saving}
                  className="btn-ghost flex items-center gap-2 border border-[hsl(220,15%,88%)]"
                >
                  <RotateCcw size={14} />
                  Reset Default Rates
                </button>
                <button
                  type="button"
                  onClick={handleSaveRates}
                  disabled={saving}
                  className="btn-primary flex items-center gap-2"
                >
                  <Save size={15} />
                  {saving ? 'Saving…' : 'Save Rate Changes'}
                </button>
              </div>
            </div>
          )}

          {/* Integrations & Alerts */}
          {activeTab === 'integrations' && (
            <form onSubmit={handleSaveSettings} className="space-y-6 max-w-3xl">
              <div className="p-4 rounded-xl border border-[hsl(220,15%,88%)] space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">WhatsApp Bill Notifications</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Preferences saved in Neon PostgreSQL for WhatsApp dispatch.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={settings.whatsappEnabled}
                      onChange={(e) => setSettings({ ...settings, whatsappEnabled: e.target.checked })}
                    />
                    <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:bg-[hsl(210,67%,23%)] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
                  </label>
                </div>

                <div>
                  <label className="label-text" htmlFor="wa-template">Default Message Template</label>
                  <textarea
                    id="wa-template"
                    rows={3}
                    className="input-field font-mono text-xs"
                    value={settings.whatsappTemplate}
                    onChange={(e) => setSettings({ ...settings, whatsappTemplate: e.target.value })}
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Available placeholders: {'{hawkerName}'}, {'{date}'}, {'{totalBill}'}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[hsl(220,15%,88%)] space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Google Sheets Sync</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Target spreadsheet ID for Google Sheets integration.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={settings.autoSyncSheets}
                      onChange={(e) => setSettings({ ...settings, autoSyncSheets: e.target.checked })}
                    />
                    <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:bg-[hsl(210,67%,23%)] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
                  </label>
                </div>

                <div>
                  <label className="label-text" htmlFor="sheet-id">Google Sheet ID</label>
                  <input
                    id="sheet-id"
                    type="text"
                    className="input-field font-mono"
                    placeholder="e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                    value={settings.googleSheetId}
                    onChange={(e) => setSettings({ ...settings, googleSheetId: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[hsl(220,15%,88%)]">
                <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
                  <Save size={15} />
                  {saving ? 'Saving…' : 'Save Integration Preferences'}
                </button>
              </div>
            </form>
          )}

          {/* Security */}
          {activeTab === 'security' && (
            <form onSubmit={handleChangePassword} className="space-y-5 max-w-lg">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Change Account Password</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Updating your password signs out all other active sessions automatically.
                </p>
              </div>
              <div>
                <label className="label-text" htmlFor="sec-current-pw">Current Password</label>
                <input
                  id="sec-current-pw"
                  type="password"
                  autoComplete="current-password"
                  className="input-field"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label-text" htmlFor="sec-new-pw">New Password</label>
                <input
                  id="sec-new-pw"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  className="input-field"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label-text" htmlFor="sec-confirm-pw">Confirm New Password</label>
                <input
                  id="sec-confirm-pw"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  className="input-field"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end pt-2 border-t border-[hsl(220,15%,88%)]">
                <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
                  <Shield size={15} />
                  {saving ? 'Updating…' : 'Update Password'}
                </button>
              </div>
            </form>
          )}

          {/* Database & Backup */}
          {activeTab === 'data' && (
            <div className="space-y-6 max-w-3xl">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl p-4 bg-[hsl(210,67%,96%)]">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Hawkers in DB</p>
                  <p className="text-2xl font-bold text-[hsl(210,67%,23%)] tabular-nums mt-1">{stats.hawkers}</p>
                </div>
                <div className="rounded-xl p-4 bg-green-50">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Billing Records</p>
                  <p className="text-2xl font-bold text-green-700 tabular-nums mt-1">{stats.bills}</p>
                </div>
                <div className="rounded-xl p-4 bg-amber-50">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Active Newspapers</p>
                  <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{stats.papers}</p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[hsl(220,15%,88%)] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Export Database Backup</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Downloads a live JSON export of all hawkers, newspapers, bills, and settings from Neon PostgreSQL.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="btn-primary flex items-center gap-2"
                >
                  <Download size={15} />
                  Download JSON Backup
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
