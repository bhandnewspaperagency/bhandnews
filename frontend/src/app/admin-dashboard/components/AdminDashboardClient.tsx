'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AdminSidebar from '@/components/AdminSidebar';
import AdminTopbar from './AdminTopbar';
import DashboardOverview from './DashboardOverview';
import DailyBillingEntry from './DailyBillingEntry';
import HawkerRegistry from './HawkerRegistry';
import MonthlyTrackerView from './MonthlyTrackerView';
import ReportsView from './ReportsView';
import SettingsView from './SettingsView';
import { apiClient } from '@/lib/api-client';

export default function AdminDashboardClient() {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState('dashboard');
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient.auth
      .me()
      .then(({ user }) => {
        if (cancelled) return;
        if (!user || user.role !== 'admin') {
          router.replace('/sign-up-login-screen');
          return;
        }
        setAuthChecked(true);
      })
      .catch(() => {
        if (!cancelled) {
          router.replace('/sign-up-login-screen');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[hsl(220,20%,97%)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[hsl(210,67%,23%)] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Verifying admin session…</p>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    switch (activeSection) {
      case 'dashboard': return <DashboardOverview onNavigate={setActiveSection} />;
      case 'billing': return <DailyBillingEntry />;
      case 'hawkers': return <HawkerRegistry />;
      case 'monthly': return <MonthlyTrackerView />;
      case 'reports': return <ReportsView />;
      case 'settings': return <SettingsView />;
      default: return <DashboardOverview onNavigate={setActiveSection} />;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[hsl(220,20%,97%)]">
      <AdminSidebar activeSection={activeSection} onSectionChange={setActiveSection} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <AdminTopbar activeSection={activeSection} onNavigate={setActiveSection} />
        <main className="flex-1 overflow-y-auto scrollbar-thin">
          <div className="max-w-screen-2xl mx-auto px-6 py-6 xl:px-8 2xl:px-10">
            {renderContent()}
          </div>
        </main>
      </div>
    </div>
  );
}
