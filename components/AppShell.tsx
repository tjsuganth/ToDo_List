'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SignOutButton as FreebuffSignOutButton } from '@freebuff/auth/react';
import {
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  ListTodo,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from './AppProvider';
import { ReminderManager } from './ReminderManager';
import { useNotificationPermission } from '@/lib/use-notifications';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const MAIN_NAV: NavItem[] = [
  { href: '/', label: 'Today', icon: CheckCircle2 },
  { href: '/new', label: 'New Task', icon: Plus },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/tasks', label: 'All Tasks', icon: ListTodo },
];

const BOTTOM_NAV: NavItem[] = [
  { href: '/', label: 'Today', icon: CheckCircle2 },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/new', label: 'New', icon: Plus },
  { href: '/tasks', label: 'Tasks', icon: ListTodo },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/tasks') return pathname === '/tasks' || pathname.startsWith('/tasks/');
  return pathname === href;
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className={`brand${compact ? ' is-compact' : ''}`} aria-label="to-do, go to today">
      to-do<span className="brand-dot">.</span>
    </Link>
  );
}

function RailNav({ pathname }: { pathname: string }) {
  return (
    <nav className="rail-nav" aria-label="Main navigation">
      {MAIN_NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={`nav-link${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function TopNav({ pathname }: { pathname: string }) {
  return (
    <nav className="topbar-nav" aria-label="Main navigation">
      {MAIN_NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={`nav-link${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

interface AccountInfo {
  name: string | null;
  email: string | null;
  signOut: 'freebuff' | 'github';
}

function SignOutButton({
  kind,
  className = 'text-link-btn',
}: {
  kind: AccountInfo['signOut'];
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  if (kind !== 'github') {
    return <FreebuffSignOutButton className={className}>Sign out</FreebuffSignOutButton>;
  }

  async function handleSignOut() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch('/auth/signout', { method: 'POST' });
    } catch {
      /* Go to the home page anyway; the cookie check there decides what to show. */
    }
    window.location.assign('/');
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => void handleSignOut()}
      disabled={busy}
    >
      Sign out
    </button>
  );
}

function AccountBox({ account }: { account: AccountInfo }) {
  return (
    <div className="account-box">
      <p className="account-label">Signed in as</p>
      <p className="account-name">{account.email ?? account.name ?? 'your account'}</p>
      <SignOutButton kind={account.signOut} />
    </div>
  );
}

function HeaderBell() {
  const { permission, request } = useNotificationPermission();
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const granted = permission === 'granted';

  async function handleClick() {
    if (busy) return;
    if (granted) {
      notify('Browser reminders are on.');
      return;
    }
    if (permission === 'denied') {
      notify('Notifications are blocked in your browser settings.', 'error');
      return;
    }
    if (permission === 'unsupported') {
      notify('This browser does not support notifications.', 'error');
      return;
    }

    setBusy(true);
    const next = await request();
    setBusy(false);
    if (next === 'granted') notify('Browser reminders are on.');
    else if (next === 'denied') notify('Notifications were blocked. You can allow them in browser settings.', 'error');
    else if (next === 'unsupported') notify('This browser does not support notifications.', 'error');
  }

  return (
    <button
      type="button"
      className={`header-bell${granted ? ' is-on' : ''}`}
      onClick={() => void handleClick()}
      disabled={busy}
      aria-label={granted ? 'Browser reminders are on' : 'Enable browser reminders'}
      title={granted ? 'Browser reminders are on' : 'Enable browser reminders'}
    >
      {granted ? <BellRing size={19} strokeWidth={1.5} /> : <Bell size={19} strokeWidth={1.5} />}
      {granted && <span className="bell-dot" aria-hidden="true" />}
    </button>
  );
}

function NotificationCard() {
  const { permission, request } = useNotificationPermission();
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);

  async function handleEnable() {
    if (busy) return;
    setBusy(true);
    const next = await request();
    setBusy(false);
    if (next === 'granted') notify('Browser reminders are on.');
    else if (next === 'denied') notify('Notifications were blocked. You can allow them in browser settings.', 'error');
    else if (next === 'unsupported') notify('This browser does not support notifications.', 'error');
  }

  const copy =
    permission === 'granted'
      ? 'Browser reminders are on. A gentle nudge will appear when a task is due.'
      : permission === 'denied'
        ? 'Notifications are blocked in your browser settings.'
        : permission === 'unsupported'
          ? 'This browser does not support notifications.'
          : 'Get a gentle nudge when a task is due.';

  return (
    <div className="reminder-card">
      <div className="reminder-card-head">
        <BellRing size={17} strokeWidth={1.5} aria-hidden="true" />
        <span>Reminders</span>
        {permission === 'granted' && <span className="status-pill">On</span>}
      </div>
      <p>{copy}</p>
      {permission !== 'granted' && permission !== 'denied' && permission !== 'unsupported' && (
        <button
          type="button"
          className="btn btn-small"
          onClick={() => void handleEnable()}
          disabled={busy || permission === null}
        >
          {busy ? 'Asking...' : 'Enable notifications'}
        </button>
      )}
    </div>
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {BOTTOM_NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        const isAdd = href === '/new';
        return (
          <Link
            key={href}
            href={href}
            className={`bottom-link${isAdd ? ' bottom-add' : ''}${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {isAdd ? (
              <span className="add-circle">
                <Icon size={25} strokeWidth={1.5} aria-hidden="true" />
              </span>
            ) : (
              <Icon size={21} strokeWidth={1.5} aria-hidden="true" />
            )}
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <div className="toast-region" aria-live="polite" aria-atomic="true">
      <div key={toast.id} className={`toast${toast.tone === 'error' ? ' is-error' : ''}`} role="status">
        {toast.message}
      </div>
    </div>
  );
}

export function AppShell({
  children,
  account = null,
}: {
  children: React.ReactNode;
  account?: AccountInfo | null;
}) {
  const pathname = usePathname();
  const accountLabel = account ? account.email ?? account.name ?? 'your account' : '';

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <aside className="rail" aria-label="Sidebar">
        <div>
          <Brand />
          <p className="brand-tagline">a quiet place for your day</p>
        </div>
        <RailNav pathname={pathname} />
        <div className="rail-footer">
          <NotificationCard />
          {account && <AccountBox account={account} />}
        </div>
      </aside>

      <header className="topbar">
        <Brand compact />
        <TopNav pathname={pathname} />
        <div className="topbar-right">
          {account && (
            <div className="topbar-account">
              <span className="account-name">{accountLabel}</span>
              <SignOutButton kind={account.signOut} />
            </div>
          )}
          <HeaderBell />
        </div>
      </header>

      <header className="mobile-header">
        <Brand compact />
        <div className="mobile-actions">
          {account && <SignOutButton kind={account.signOut} className="text-link-btn mobile-signout" />}
          <HeaderBell />
        </div>
      </header>

      <main id="main" className="main">
        <div className="page-wrap">{children}</div>
      </main>

      <BottomNav pathname={pathname} />
      <ReminderManager />
      <Toast />
    </>
  );
}
