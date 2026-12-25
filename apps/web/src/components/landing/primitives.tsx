import Link from 'next/link';
import { type ReactNode } from 'react';

export function Section({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`border-t border-night-line px-6 py-20 md:py-28 ${className}`}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 border border-paper bg-paper px-5 py-2.5 text-ink transition-opacity hover:opacity-85"
    >
      {children}
      <span aria-hidden>→</span>
    </Link>
  );
}

export function GhostLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 border border-night-line px-5 py-2.5 text-paper transition-colors hover:border-paper"
    >
      {children}
    </Link>
  );
}
