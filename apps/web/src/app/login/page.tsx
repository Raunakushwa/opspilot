'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ApiError, apiFetch } from '@/lib/api';

const DEMO_PASSWORD = 'demo-password-1234';

const DEMO_ACCOUNTS = [
  {
    name: 'Ada',
    role: 'Owner',
    email: 'ada@acme.test',
    can: 'Can do everything, including approve a rollback. Start here.',
  },
  {
    name: 'Grace',
    role: 'Engineer',
    email: 'grace@acme.test',
    can: 'Can investigate, but cannot approve a rollback.',
  },
  { name: 'Noor', role: 'Viewer', email: 'noor@acme.test', can: 'Can only look.' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const signIn = async (credentials: { email: string; password: string }) => {
    setPending(credentials.email);
    setError(null);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      router.replace('/incidents');
    } catch (err) {
      // The API deliberately does not say which half was wrong.
      setError(err instanceof ApiError ? err.problem.title : 'Unable to sign in');
      setPending(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
      <Link href="/" className="text-sm text-ink-muted hover:text-ink">
        ← OpsPilot
      </Link>
      <h1 className="mt-4 text-4xl sm:text-5xl">Who are you today?</h1>
      <p className="mt-3 text-ink-muted">
        Pick a demo person. Each one is allowed to do different things.
      </p>

      <ul className="mt-8 grid gap-3">
        {DEMO_ACCOUNTS.map((account, index) => (
          <li
            key={account.email}
            className="animate-rise"
            style={{ animationDelay: `${String(index * 80)}ms` }}
          >
            <button
              type="button"
              disabled={pending !== null}
              onClick={() => {
                void signIn({ email: account.email, password: DEMO_PASSWORD });
              }}
              className="group flex w-full items-center justify-between gap-4 border border-ink p-4 text-left transition-colors hover:bg-ink hover:text-paper disabled:opacity-50"
            >
              <span>
                <span className="font-display text-xl">
                  {account.name}, {account.role.toLowerCase()}
                </span>
                <span className="block text-sm">{account.can}</span>
              </span>
              <span aria-hidden className="transition-transform group-hover:translate-x-1">
                {pending === account.email ? '…' : '→'}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" className="mt-4 text-sev1">
          {error}
        </p>
      ) : null}

      <details className="mt-6">
        <summary className="w-fit text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
          Use an email and password instead
        </summary>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void signIn({ email, password });
          }}
          className="mt-4 grid gap-3"
        >
          <label className="grid gap-1 text-sm">
            Email
            <input
              type="email"
              value={email}
              autoComplete="username"
              required
              onChange={(event) => {
                setEmail(event.target.value);
              }}
              className="border border-ink bg-paper p-2.5"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Password
            <input
              type="password"
              value={password}
              autoComplete="current-password"
              required
              onChange={(event) => {
                setPassword(event.target.value);
              }}
              className="border border-ink bg-paper p-2.5"
            />
          </label>
          <button
            type="submit"
            disabled={pending !== null}
            className="border border-ink bg-ink px-3 py-2.5 text-paper disabled:opacity-40"
          >
            Sign in
          </button>
        </form>
      </details>
    </main>
  );
}
