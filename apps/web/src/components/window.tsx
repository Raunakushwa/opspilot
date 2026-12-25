import { type ReactNode } from 'react';

export interface WindowProps {
  title: string;
  /** Short right-aligned metadata in the title bar, e.g. a timestamp or count. */
  meta?: string;
  children: ReactNode;
  className?: string;
}

/** The primitive every panel is built from: a framed window with a black title bar. */
export function Window({ title, meta, children, className = '' }: WindowProps) {
  return (
    <section className={`flex flex-col border border-ink bg-paper ${className}`}>
      <header className="flex items-baseline justify-between gap-4 bg-ink px-4 py-2 text-paper">
        <h2 className="text-sm leading-normal tracking-normal">{title}</h2>
        {meta ? <span className="text-xs text-panel-edge">{meta}</span> : null}
      </header>
      <div className="flex-1 p-4 sm:p-5">{children}</div>
    </section>
  );
}
