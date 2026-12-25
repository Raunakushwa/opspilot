import { type Metadata } from 'next';
import Link from 'next/link';

import { GhostLink, PrimaryLink, Section } from '@/components/landing/primitives';
import { Story } from '@/components/landing/story';

export const metadata: Metadata = {
  title: 'OpsPilot: find out why it broke',
  description:
    'When software breaks, OpsPilot investigates, explains the likely cause with proof, and lets a person approve the fix.',
};

const PROMISES = [
  {
    title: 'It shows its proof',
    body: 'The AI can only point to things it really read. Made-up sources are removed by code before you see the answer.',
  },
  {
    title: 'It cannot change anything',
    body: 'The AI has no write access. It can suggest a fix, and a person with the right role approves or rejects it.',
  },
  {
    title: 'Teams stay separate',
    body: 'The database itself blocks one organization from reading the data of another.',
  },
];

const STACK = [
  { part: 'Website', job: 'What you see and click', tools: 'Next.js, React, Tailwind' },
  { part: 'API', job: 'Checks who may do what, saves the data', tools: 'Fastify, PostgreSQL' },
  { part: 'Worker', job: 'Runs slow jobs in the background', tools: 'BullMQ, Redis' },
  {
    part: 'AI service',
    job: 'Investigates and writes the answer',
    tools: 'Python, LangGraph, Qdrant',
  },
];

const CODE_URL = 'https://github.com/Raunakushwa/opspilot';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-night text-paper">
      <header className="px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <span className="font-display text-xl">OpsPilot</span>
          <Link href="/login" className="underline underline-offset-4 hover:no-underline">
            Sign in
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden px-6">
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-right"
          style={{ backgroundImage: 'url(/art/hero.svg)' }}
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-night via-night/80 to-night/10"
        />
        <div className="animate-rise relative mx-auto max-w-6xl py-24 md:py-32">
          <h1 className="max-w-3xl text-5xl md:text-7xl">Something broke. Find out why.</h1>
          <p className="mt-6 max-w-xl text-lg text-paper/80">
            OpsPilot investigates problems in your software, explains the likely cause with proof,
            and suggests a fix for you to approve.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <PrimaryLink href="/login">Try the demo</PrimaryLink>
            <GhostLink href={CODE_URL}>Read the code</GhostLink>
          </div>
        </div>
      </section>

      <Section id="how">
        <h2 className="mb-10 text-4xl md:text-5xl">How it works</h2>
        <Story />
      </Section>

      <Section>
        <h2 className="text-4xl md:text-5xl">Why you can trust it</h2>
        <div className="mt-10 grid gap-10 md:grid-cols-3">
          {PROMISES.map((promise) => (
            <div key={promise.title} className="border-t border-paper pt-4">
              <h3 className="text-2xl">{promise.title}</h3>
              <p className="mt-3 text-paper/75">{promise.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <h2 className="text-4xl md:text-5xl">What it is made of</h2>
        <dl className="mt-10 border-t border-night-line">
          {STACK.map((row) => (
            <div
              key={row.part}
              className="grid gap-x-6 gap-y-1 border-b border-night-line py-5 sm:grid-cols-[10rem_1fr_1fr]"
            >
              <dt className="font-display text-xl">{row.part}</dt>
              <dd>{row.job}</dd>
              <dd className="text-paper/70">{row.tools}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <footer className="border-t border-night-line px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <PrimaryLink href="/login">Try the demo</PrimaryLink>
          <p className="mt-8 max-w-2xl text-sm text-paper/70">
            This is a portfolio project. The incidents, logs and metrics are sample data, and an
            approved rollback is recorded, not performed on a real system.
          </p>
        </div>
      </footer>
    </div>
  );
}
