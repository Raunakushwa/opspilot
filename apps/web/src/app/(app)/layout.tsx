'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';

import { useLogout, useMe } from '@/hooks/api';
import { useRealtime } from '@/hooks/use-realtime';
import { useSessionStore } from '@/stores/session';

const NAV = [
  { href: '/incidents', label: 'Incidents' },
  { href: '/audit', label: 'Audit log' },
  { href: '/sources', label: 'Data sources' },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const logout = useLogout();
  const { organizationId, setOrganization, resolve } = useSessionStore();

  // One subscription for the whole app: incident and AI events refresh the
  // pages that show them, so nothing here polls.
  useRealtime(organizationId);

  // Memoised so the effect below does not re-run on every render.
  const memberships = useMemo(() => me.data?.memberships ?? [], [me.data]);

  useEffect(() => {
    // The server is the authority; this only avoids rendering an empty shell
    // to someone whose session has expired.
    if (me.isError) router.replace('/login');
  }, [me.isError, router]);

  useEffect(() => {
    if (memberships.length > 0) resolve(memberships);
  }, [memberships, resolve]);

  if (me.isPending) {
    return <p className="p-6 text-ink-muted">Loading…</p>;
  }

  const active = memberships.find((membership) => membership.organizationId === organizationId);

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-ink px-4 py-3">
        <Link href="/incidents" className="font-display text-lg">
          OpsPilot
        </Link>

        <nav className="flex items-center gap-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-1 text-sm transition-colors ${
                pathname.startsWith(item.href) ? 'bg-ink text-paper' : 'hover:bg-panel'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-4 text-sm">
          {memberships.length > 1 ? (
            <select
              value={organizationId ?? ''}
              onChange={(event) => {
                setOrganization(event.target.value);
              }}
              aria-label="Organization"
              className="border border-ink bg-paper px-2 py-1"
            >
              {memberships.map((membership) => (
                <option key={membership.organizationId} value={membership.organizationId}>
                  {membership.organizationName}
                </option>
              ))}
            </select>
          ) : (
            <span className="hidden text-ink-muted sm:inline">
              {active?.organizationName ?? ''}
            </span>
          )}
          <span>
            {me.data?.user.displayName}
            {active ? <span className="text-ink-muted"> ({active.role.toLowerCase()})</span> : null}
          </span>
          <button
            type="button"
            onClick={() => {
              logout.mutate(undefined, {
                onSuccess: () => {
                  router.replace('/login');
                },
              });
            }}
            className="underline underline-offset-4 hover:no-underline"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10">{children}</main>
    </div>
  );
}
