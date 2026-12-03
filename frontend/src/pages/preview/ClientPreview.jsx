import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Login from '../auth/Login';
import Header from '../../layout/Header';
import Sidebar from '../../layout/Sidebar';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/auth.context';
import { applyThemeColor, DEFAULT_THEME_COLOR } from '../../lib/theme';
import { previewChannelName } from './previewChannel';

const VIEWS = [
  { id: 'signin', label: 'Sign-in page' },
  { id: 'app', label: 'Inside the app' },
];

const noop = () => {};

/** Header and menu exactly as the client's admin would get them; page content is left blank. */
const AppView = ({ data }) => {
  const user = {
    blurasagatitle: data.title || 'Client name',
    blurasagadescription: data.description || 'Tagline',
    blurasagalogo: data.logo || '/blura_saga_logo.jpg',
    name: data.adminName || 'Administrator',
    role: 'admin',
  };
  return (
    // translateZ makes the fixed sidebar position itself inside this box, below the preview bar.
    <div className="pointer-events-none relative flex h-[calc(100vh-48px)] flex-col overflow-hidden bg-background [transform:translateZ(0)]">
      <Header user={user} sidebarOpen onToggleSidebar={noop} onLogout={noop} />
      <Sidebar open items={data.pages} preview />
      <main className="ml-[72px] flex-1 space-y-4 p-4" aria-label="Page content placeholder">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-lg bg-muted" />)}
        </div>
        <div className="h-72 rounded-lg bg-muted" />
      </main>
    </div>
  );
};

const ClientPreview = () => {
  const [params] = useSearchParams();
  const id = params.get('id');
  const [data, setData] = useState(null);
  const [ended, setEnded] = useState(false);
  const [view, setView] = useState('signin');
  const { user } = useAuth();
  const themeColor = data?.themeColor || DEFAULT_THEME_COLOR;

  // Same theme function the real app uses. Re-run after sign-in data loads, which applies the superadmin's own theme.
  useEffect(() => { applyThemeColor(themeColor); }, [themeColor, user]);

  useEffect(() => {
    if (!id || typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(previewChannelName(id));
    channel.onmessage = ({ data: message }) => {
      if (message?.type === 'state') {
        setData(message.data);
        setEnded(false);
      } else if (message?.type === 'closed') {
        setEnded(true);
      }
    };
    channel.postMessage({ type: 'ready' });
    return () => channel.close();
  }, [id]);

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Waiting for the client form. Keep it open and use its Preview button.
      </div>
    );
  }

  return (
    <div className="client-preview">
      {/* Keep the sign-in page within the space under the preview bar. */}
      <style>{'.client-preview .login-screen, .client-preview .login-screen > .relative { min-height: calc(100vh - 48px); }'}</style>
      <div className="sticky top-0 z-[100] flex h-12 items-center gap-3 border-b bg-white px-4 text-slate-900">
        <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">Preview</span>
        <span className="hidden min-w-0 truncate text-xs text-slate-500 sm:block">
          {data.host ? `https://${data.host}` : 'Web address not entered yet'}
          {' · '}
          {ended ? 'Form closed, showing the last values' : 'Updates as you type'}
        </span>
        <div className="ml-auto flex gap-1" role="group" aria-label="Preview view">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
              className={cn('whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium', view === v.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {view === 'app' ? <AppView data={data} /> : (
        <Login
          preview={{
            title: data.title || 'Client name',
            description: data.description,
            logo: data.logo,
            has_logo: Boolean(data.logo),
          }}
        />
      )}
    </div>
  );
};

export default ClientPreview;
