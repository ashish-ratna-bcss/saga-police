import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Building2, HelpCircle, KeyRound, LogOut, Menu, ScrollText } from 'lucide-react';
import ChangePasswordModal from '../components/auth/ChangePasswordModal';
import { cn } from '../lib/utils';

const PAGES = {
  '/users-management': { label: 'Clients', Icon: Building2 },
  '/audit-logs': { label: 'Audit logs', Icon: ScrollText },
  '/help': { label: 'Help', Icon: HelpCircle },
};

const STORE_KEY = 'sa-sidebar-collapsed';
const DESKTOP = '(min-width: 1024px)';

const readCollapsed = () => {
  try {
    return window.localStorage.getItem(STORE_KEY) === '1';
  } catch {
    return false;
  }
};

/** Console layout used only by the superadmin. Tenant admins and users keep the standard layout. */
const SuperadminShell = ({ user, items, onLogout }) => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  // Set on <body> so dialogs and menus, which render outside this tree, share the console theme.
  useEffect(() => {
    document.body.classList.add('sa-theme');
    return () => document.body.classList.remove('sa-theme');
  }, []);

  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  // One hamburger: folds the sidebar on wide screens, opens it as a drawer on narrow ones.
  const toggle = () => {
    if (window.matchMedia(DESKTOP).matches) {
      setCollapsed((v) => {
        try { window.localStorage.setItem(STORE_KEY, v ? '0' : '1'); } catch { /* not persisted */ }
        return !v;
      });
    } else {
      setDrawerOpen((v) => !v);
    }
  };

  const nav = (items || []).map((i) => i.path).filter((path) => PAGES[path]);
  const activePath = nav.find((path) => location.pathname.startsWith(path));
  const initials = String(user.name || user.username || 'S').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  // The drawer on narrow screens always shows labels, whatever the desktop setting.
  const mini = collapsed ? 'lg:hidden' : '';
  const center = collapsed ? 'lg:justify-center lg:px-0' : '';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {drawerOpen && (
        <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setDrawerOpen(false)} />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r bg-card transition-all duration-200 lg:static lg:translate-x-0',
          drawerOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full',
          collapsed ? 'lg:w-[72px]' : 'lg:w-60'
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-16 shrink-0 items-center justify-center border-b px-3">
          <img src="/blura_saga_logo.jpg" alt="Blura SAGA" className={cn('h-14 w-auto object-contain', mini)} />
          {collapsed && <img src="/saga_mark.png" alt="Blura SAGA" className="hidden h-11 w-11 object-contain lg:block" />}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {nav.map((path) => {
            const { label, Icon } = PAGES[path];
            const active = path === activePath;
            return (
              <Link
                key={path}
                to={path}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition', center,
                  active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {active && <span className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r bg-primary" aria-hidden />}
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className={mini}>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-1 border-t px-3 py-3">
          <div className={cn('flex items-center gap-3 px-1 pb-1', center)}>
            <span title={user.name} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-white">{initials}</span>
            <div className={cn('min-w-0 leading-tight', mini)}>
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="text-[11px] text-muted-foreground">Super admin</p>
            </div>
          </div>
          <button type="button" title="Change password" onClick={() => setPasswordOpen(true)} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground', center)}>
            <KeyRound className="h-4 w-4 shrink-0" /> <span className={mini}>Change password</span>
          </button>
          <button type="button" title="Log out" onClick={onLogout} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-primary/10 hover:text-primary', center)}>
            <LogOut className="h-4 w-4 shrink-0" /> <span className={mini}>Log out</span>
          </button>
          <img src="/Logo.png" alt="Blue Cloud Softech Solutions Limited" className={cn('mx-auto h-9 w-auto object-contain pt-1 brightness-[1.05] mix-blend-multiply', mini)} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-card">
        <div className="h-[3px] shrink-0" style={{ background: 'var(--primary-gradient)' }} aria-hidden />
        <header className="flex h-[61px] shrink-0 items-center gap-3 border-b px-3 lg:px-5">
          <button type="button" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={toggle} aria-label="Toggle sidebar">
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="truncate text-lg font-semibold tracking-tight">{PAGES[activePath]?.label || 'Control center'}</h1>
        </header>
        <main className="min-h-0 flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>

      <ChangePasswordModal isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
};

export default SuperadminShell;
