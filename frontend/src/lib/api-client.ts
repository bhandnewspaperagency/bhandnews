'use client';

import type { DailyBillingRecord, Hawker, MonthlyTrackerRow } from './mockData';
import type { AgencySettings, NewspaperRate } from './storage';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: 'admin' | 'hawker';
  hawkerId: number | null;
}

export interface ReportsSummary {
  date: string;
  kpis: {
    activeHawkers: number;
    inactiveHawkers: number;
    todayBills: number;
    todayTotal: number;
    pendingHawkers: number;
    whatsappSentToday: number;
    avgBillToday: number;
    allTimeBills: number;
    allTimeTotal: number;
  };
  monthlyTrend: { month: string; monthKey: string; total: number }[];
  newspaperVolume: { name: string; netQty: number }[];
  paymentStatus: { name: string; value: number; fill: string }[];
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const fullUrl = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;
  const res = await fetch(fullUrl, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error ?? 'Request failed', data.code);
  }
  return data as T;
}

export const apiClient = {
  health: () =>
    request<{ status: string; configured: boolean; connected: boolean; message?: string }>(
      '/api/health'
    ),

  auth: {
    me: () => request<{ user: AuthUser | null; hawker?: Hawker | null }>('/api/auth/me'),
    loginAdmin: (email: string, password: string) =>
      request<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ role: 'admin', email, password }),
      }),
    loginHawker: (hawkerName: string, password: string) =>
      request<{ user: AuthUser; hawker: Hawker }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ role: 'hawker', hawkerName, password }),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ ok: boolean; message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
  },

  googleSheets: {
    sync: () =>
      request<{
        synced: boolean;
        configured: boolean;
        sheetId?: string;
        updatedCounts?: { hawkers: number; bills: number };
        syncedAt?: string;
      }>('/api/google-sheets/sync', { method: 'POST' }),
  },

  hawkers: {
    list: (status?: 'Active' | 'Inactive') =>
      request<{ hawkers: Hawker[] }>(
        status ? `/api/hawkers?status=${encodeURIComponent(status)}` : '/api/hawkers'
      ),
    get: (id: number) => request<{ hawker: Hawker }>(`/api/hawkers/${id}`),
    create: (data: Omit<Hawker, 'id'> & { password?: string }) =>
      request<{ hawker: Hawker }>('/api/hawkers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: number, data: Partial<Omit<Hawker, 'id'>> & { password?: string }) =>
      request<{ hawker: Hawker }>(`/api/hawkers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: number) =>
      request<{ deletedId: number }>(`/api/hawkers/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: number[]) =>
      request<{ deletedCount: number; deletedIds: number[] }>('/api/hawkers', {
        method: 'DELETE',
        body: JSON.stringify({ ids }),
      }),
  },

  newspapers: {
    list: () =>
      request<{
        newspapers: (NewspaperRate & { id: number; isActive: boolean; sortOrder: number })[];
      }>('/api/newspapers'),
    create: (data: NewspaperRate) =>
      request<{ newspaper: NewspaperRate & { id: number } }>('/api/newspapers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    syncRates: (rates: NewspaperRate[]) =>
      request<{
        newspapers: (NewspaperRate & { id: number; isActive: boolean; sortOrder: number })[];
      }>('/api/newspapers', {
        method: 'PUT',
        body: JSON.stringify({ rates }),
      }),
  },

  billing: {
    list: (params?: { date?: string; hawkerId?: number }) => {
      const qs = new URLSearchParams();
      if (params?.date) qs.set('date', params.date);
      if (params?.hawkerId) qs.set('hawkerId', String(params.hawkerId));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<{ bills: DailyBillingRecord[] }>(`/api/billing${suffix}`);
    },
    create: (data: {
      hawkerId: number;
      date: string;
      paymentType: 'Cash' | 'UPI' | 'Credit';
      paymentStatus?: 'Pending' | 'Partial' | 'Paid';
      entries: { newspaper: string; supplyQty: number; returnQty: number }[];
    }) =>
      request<{ bill: DailyBillingRecord }>('/api/billing', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<Pick<DailyBillingRecord, 'paymentStatus' | 'paymentType' | 'whatsappSent'>>
    ) =>
      request<{ bill: DailyBillingRecord }>(`/api/billing/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request<{ deletedId: string }>(`/api/billing/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
  },

  monthlyTracker: {
    get: (month?: string) =>
      request<{ rows: MonthlyTrackerRow[]; month: string }>(
        month ? `/api/monthly-tracker?month=${encodeURIComponent(month)}` : '/api/monthly-tracker'
      ),
  },

  reports: {
    summary: (date?: string) =>
      request<ReportsSummary>(
        date ? `/api/reports/summary?date=${encodeURIComponent(date)}` : '/api/reports/summary'
      ),
  },

  settings: {
    get: () => request<{ settings: AgencySettings }>('/api/settings'),
    update: (data: Partial<AgencySettings>) =>
      request<{ settings: AgencySettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
};
