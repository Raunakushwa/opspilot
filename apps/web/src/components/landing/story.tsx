'use client';

import { useEffect, useState } from 'react';

import { Dot } from '@/components/badges';

const SCENES = [
  { title: 'Something breaks', text: 'Card payments start failing. An incident opens.' },
  { title: 'The AI investigates', text: 'It checks what changed, the errors and your docs.' },
  { title: 'You get the reason', text: 'In plain words, with the proof it found.' },
  { title: 'You decide', text: 'It suggests a fix. Nothing happens until you approve.' },
];

const SCENE_MS = 4500;

/**
 * The product in four pictures. It advances by itself until someone picks a
 * step or pauses it, and never advances for people who prefer less motion.
 */
export function Story() {
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => {
      setScene((current) => (current + 1) % SCENES.length);
    }, SCENE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [playing, scene]);

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
      <div>
        <ol className="grid gap-1">
          {SCENES.map((item, index) => {
            const active = index === scene;
            return (
              <li key={item.title}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setScene(index);
                    setPlaying(false);
                  }}
                  className={`w-full py-3 text-left transition-opacity ${
                    active ? '' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span className="font-display text-2xl">
                    {index + 1}. {item.title}
                  </span>
                  <span className="mt-1 block text-paper/75">{item.text}</span>
                  <span aria-hidden className="mt-3 block h-0.5 bg-night-line">
                    {active ? (
                      <span
                        key={String(playing)}
                        className="animate-grow block h-full bg-mint"
                        style={
                          playing
                            ? {
                                animationDuration: `${String(SCENE_MS)}ms`,
                                animationTimingFunction: 'linear',
                              }
                            : undefined
                        }
                      />
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={() => {
            setPlaying((current) => !current);
          }}
          className="mt-4 text-sm text-paper/75 underline underline-offset-4 hover:text-paper motion-reduce:hidden"
        >
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>

      <div className="flex min-h-80 flex-col border border-paper/40 bg-paper text-ink">
        <p className="bg-ink px-4 py-2 text-sm text-paper">Example incident</p>
        <div key={scene} className="grid flex-1 content-center p-6">
          <Scene index={scene} />
        </div>
      </div>
    </div>
  );
}

function Scene({ index }: { index: number }) {
  if (index === 0) return <Breaks />;
  if (index === 1) return <Investigates />;
  if (index === 2) return <Explains />;
  return <Decides />;
}

const ERROR_RATES = [4, 4, 5, 4, 5, 4, 14, 26, 41, 58, 74, 92];

function Breaks() {
  return (
    <div>
      <p className="flex items-center gap-3">
        <Dot className="bg-sev1" live />
        Card payments are failing
      </p>
      <div className="mt-6 flex h-28 items-end gap-1.5 border-b border-ink" aria-hidden>
        {ERROR_RATES.map((height, position) => (
          <span
            key={position}
            className={`animate-rise flex-1 ${height > 10 ? 'bg-sev1' : 'bg-panel-edge'}`}
            style={{ height: `${String(height)}%`, animationDelay: `${String(position * 70)}ms` }}
          />
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-muted">Failed payments over the last hour</p>
    </div>
  );
}

function Investigates() {
  return (
    <ul className="grid gap-4">
      {[
        ['Deployments', 'A new version went out 6 minutes before'],
        ['Error logs', 'Database connections are running out'],
        ['Past incidents', 'The same thing happened before'],
      ].map(([source, finding], position) => (
        <li
          key={source}
          className="animate-rise grid grid-cols-[1.5rem_1fr]"
          style={{ animationDelay: `${String(position * 600)}ms` }}
        >
          <span aria-hidden className="text-ok">
            ✓
          </span>
          <span>
            {source}
            <span className="block text-sm text-ink-muted">{finding}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Explains() {
  return (
    <div className="animate-rise">
      <p className="font-display text-xl leading-snug">
        The last deployment cut database connections from 40 to 8, so payments are stuck waiting.
      </p>
      <div className="mt-5 h-2 w-40 border border-ink" aria-hidden>
        <span className="animate-grow block h-full w-[80%] bg-ok" />
      </div>
      <p className="mt-2 text-sm text-ink-muted">Fairly sure, based on 3 things it read</p>
    </div>
  );
}

function Decides() {
  return (
    <div className="animate-rise">
      <p className="font-display text-xl">Go back to the previous version?</p>
      <p className="mt-2 text-sm text-ink-muted">Suggested by the AI. Waiting for a person.</p>
      <div className="mt-5 flex gap-2" aria-hidden>
        <span className="border border-ink bg-ink px-4 py-2 text-paper">Approve rollback</span>
        <span className="border border-ink px-4 py-2">Reject</span>
      </div>
    </div>
  );
}
