import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_CONFIG } from './data/defaultConfig';
import { loadConfig } from './services/storage';
import type { InvitationConfig } from './types/invitation';
import { InvitationPage } from './components/InvitationPage';
import { AdminDashboard } from './components/AdminDashboard';

function isInitialAdminRoute(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path.endsWith('/admin') || path.endsWith('/admin.html') || hash.startsWith('#/admin');
}

export default function App() {
  const [config, setConfig] = useState<InvitationConfig>(DEFAULT_CONFIG);
  const [mode, setMode] = useState<'invitation' | 'admin'>(() =>
    isInitialAdminRoute() ? 'admin' : 'invitation'
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    loadConfig().then(setConfig);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const openAdmin = () => {
    window.location.hash = '#/admin';
    setMode('admin');
  };

  const openInvitation = () => {
    if (window.location.hash.startsWith('#/admin')) {
      window.location.hash = '';
    }
    setMode('invitation');
  };

  return (
    <>
      {mode === 'admin' ? (
        <AdminDashboard
          config={config}
          onConfigChange={setConfig}
          onBackToInvitation={openInvitation}
          onToast={showToast}
        />
      ) : (
        <InvitationPage
          config={config}
          onOpenAdmin={openAdmin}
          onToast={showToast}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--bg-sogan)] px-5 py-2.5 text-xs font-semibold text-[var(--gold-soft)] shadow-xl"
        >
          {toast}
        </div>
      )}
    </>
  );
}
