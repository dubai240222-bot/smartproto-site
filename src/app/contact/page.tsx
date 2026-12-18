'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { PUBLIC_CONTACT_EMAIL } from '@/lib/contact-public';

type SubmitState = 'idle' | 'sending' | 'done' | 'error';

export default function ContactPage() {
  const [topic, setTopic] = useState('proposal');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [body, setBody] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [state, setState] = useState<SubmitState>('idle');
  const [message, setMessage] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setState('sending');
    setMessage('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          name,
          email,
          body,
          website: honeypot,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setState('error');
        setMessage(data.message || data.error || 'Не удалось отправить.');
        return;
      }
      setState('done');
      setMessage(data.message || 'Спасибо. Сообщение передано редакции.');
      setName('');
      setEmail('');
      setBody('');
    } catch {
      setState('error');
      setMessage('Сеть недоступна. Напишите напрямую на почту.');
    }
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-6 lg:px-8">
      <p className="text-[12px] font-medium tracking-wide text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--accent)]">
          ← SmartProto
        </Link>
      </p>
      <h1 className="mt-3 font-serif text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
        Написать редакции
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--muted)] sm:text-[15px]">
        Предложение, вопрос, ошибка на сайте или сотрудничество. Письма читает редакция SmartProto.
      </p>
      <p className="mt-3 text-sm text-[var(--text)]">
        Почта:{' '}
        <a
          className="font-medium text-[var(--accent)] hover:underline"
          href={`mailto:${PUBLIC_CONTACT_EMAIL}`}
        >
          {PUBLIC_CONTACT_EMAIL}
        </a>
      </p>

      {state === 'done' ? (
        <div className="mt-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-sm font-medium text-[var(--text)]">{message}</p>
          <button
            type="button"
            className="mt-4 text-xs font-semibold text-[var(--accent)] hover:underline"
            onClick={() => {
              setState('idle');
              setMessage('');
            }}
          >
            Написать ещё
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="relative mt-8 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Тема
            </span>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text)] outline-none ring-[var(--accent)] focus:ring-1"
            >
              <option value="proposal">Предложение</option>
              <option value="question">Вопрос</option>
              <option value="error">Ошибка на сайте</option>
              <option value="press">Сотрудничество / пресса</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Сообщение <span className="text-[var(--accent)]">*</span>
            </span>
            <textarea
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={6}
              maxLength={2000}
              placeholder="Коротко, по делу"
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text)] outline-none ring-[var(--accent)] focus:ring-1"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Имя
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text)] outline-none ring-[var(--accent)] focus:ring-1"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Ваш email <span className="text-[var(--accent)]">*</span>
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={120}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text)] outline-none ring-[var(--accent)] focus:ring-1"
              />
            </label>
          </div>

          <label className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden" aria-hidden>
            Company
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </label>

          {state === 'error' && message ? (
            <p className="text-sm text-red-700 dark:text-red-400">{message}</p>
          ) : null}

          <button
            type="submit"
            disabled={state === 'sending'}
            className="inline-flex items-center justify-center rounded-md bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
          >
            {state === 'sending' ? 'Отправляем…' : 'Отправить'}
          </button>
          <p className="text-[11px] leading-relaxed text-[var(--muted)]">
            Можно сразу написать на{' '}
            <a className="underline hover:text-[var(--accent)]" href={`mailto:${PUBLIC_CONTACT_EMAIL}`}>
              {PUBLIC_CONTACT_EMAIL}
            </a>
            . Email читателя на сайт не публикуется.
          </p>
        </form>
      )}
    </main>
  );
}
