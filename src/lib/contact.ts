/**
 * Public contact / feedback door.
 * Stores messages locally; never publishes. Email is shown on the site.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { PUBLIC_CONTACT_EMAIL } from '@/lib/contact-public';

function stripUserText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export { PUBLIC_CONTACT_EMAIL };

const MAX_NAME = 80;
const MAX_EMAIL = 120;
const MAX_BODY = 2000;
const MAX_TOPIC = 40;
const RATE_LIMIT_PER_HOUR = 5;
const RATE_LIMIT_BURST_PER_10_MIN = 3;

export const CONTACT_TOPICS = ['proposal', 'question', 'error', 'press'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export type ContactMessage = {
  id: string;
  topic: ContactTopic;
  name: string;
  email: string;
  body: string;
  createdAt: string;
};

export type ContactAcceptResult =
  | { ok: true; id: string; message: string }
  | { ok: false; code: 'VALIDATION' | 'RATE_LIMIT' | 'SPAM'; message: string };

function dataRoot(): string {
  return process.env.SMARTPROTO_DATA_DIR || path.resolve(process.cwd(), 'data');
}

function inboxDir(): string {
  return path.join(dataRoot(), 'contact');
}

function rateDir(): string {
  return path.join(inboxDir(), 'rate');
}

function isContactTopic(v: string): v is ContactTopic {
  return (CONTACT_TOPICS as readonly string[]).includes(v);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= MAX_EMAIL;
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(inboxDir(), { recursive: true });
  await fs.mkdir(rateDir(), { recursive: true });
}

function clientKey(ip: string): string {
  return createHash('sha256').update(`contact:${ip || 'unknown'}`).digest('hex').slice(0, 24);
}

type RateState = { stamps: number[] };

async function checkRateLimit(ip: string): Promise<boolean> {
  await ensureDirs();
  const now = Date.now();
  const file = path.join(rateDir(), `${clientKey(ip)}.json`);
  let state: RateState = { stamps: [] };
  try {
    const parsed = JSON.parse(await fs.readFile(file, 'utf8')) as RateState;
    state.stamps = Array.isArray(parsed.stamps)
      ? parsed.stamps.filter((t) => now - t < 60 * 60 * 1000)
      : [];
  } catch {
    /* empty */
  }
  const burst = state.stamps.filter((t) => now - t < 10 * 60 * 1000);
  if (burst.length >= RATE_LIMIT_BURST_PER_10_MIN || state.stamps.length >= RATE_LIMIT_PER_HOUR) {
    return false;
  }
  state.stamps.push(now);
  await fs.writeFile(file, `${JSON.stringify(state)}\n`);
  return true;
}

export function publicContactEmail(): string {
  const fromEnv = (process.env.SMARTPROTO_CONTACT_EMAIL || '').trim().toLowerCase();
  if (fromEnv && isValidEmail(fromEnv)) return fromEnv;
  return PUBLIC_CONTACT_EMAIL;
}

export async function acceptContactMessage(opts: {
  topic?: string;
  name?: string;
  email?: string;
  body?: string;
  honeypot?: string;
  ip?: string;
}): Promise<ContactAcceptResult> {
  if (stripUserText(opts.honeypot, 80)) {
    return { ok: true, id: 'ignored', message: 'Спасибо. Сообщение передано редакции.' };
  }

  const topicRaw = stripUserText(opts.topic || 'question', MAX_TOPIC);
  const topic: ContactTopic = isContactTopic(topicRaw) ? topicRaw : 'question';
  const name = stripUserText(opts.name, MAX_NAME);
  const email = stripUserText(opts.email, MAX_EMAIL).toLowerCase();
  const body = stripUserText(opts.body, MAX_BODY);

  if (!body || body.length < 8) {
    return { ok: false, code: 'VALIDATION', message: 'Напишите сообщение (минимум несколько слов).' };
  }
  if (!email || !isValidEmail(email)) {
    return { ok: false, code: 'VALIDATION', message: 'Укажите рабочий email, чтобы мы могли ответить.' };
  }

  const okRate = await checkRateLimit(opts.ip || 'unknown');
  if (!okRate) {
    return { ok: false, code: 'RATE_LIMIT', message: 'Слишком много писем подряд. Попробуйте позже.' };
  }

  const msg: ContactMessage = {
    id: `c-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`,
    topic,
    name: name || 'Читатель',
    email,
    body,
    createdAt: new Date().toISOString(),
  };

  await ensureDirs();
  await fs.writeFile(path.join(inboxDir(), `${msg.id}.json`), `${JSON.stringify(msg, null, 2)}\n`);
  await forwardContactWebhook(msg);

  return {
    ok: true,
    id: msg.id,
    message: `Спасибо. Письмо ушло в редакцию SmartProto (${publicContactEmail()}).`,
  };
}

async function forwardContactWebhook(msg: ContactMessage): Promise<void> {
  const url = (process.env.SMARTPROTO_CONTACT_WEBHOOK_URL || '').trim();
  if (!/^https:\/\//i.test(url)) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: publicContactEmail(),
        topic: msg.topic,
        name: msg.name,
        email: msg.email,
        body: msg.body,
        createdAt: msg.createdAt,
        id: msg.id,
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    /* inbox file is the source of truth */
  }
}

export async function listContactMessages(): Promise<ContactMessage[]> {
  await ensureDirs();
  const names = await fs.readdir(inboxDir());
  const out: ContactMessage[] = [];
  for (const name of names) {
    if (!name.endsWith('.json') || name === 'rate') continue;
    try {
      const raw = await fs.readFile(path.join(inboxDir(), name), 'utf8');
      out.push(JSON.parse(raw) as ContactMessage);
    } catch {
      /* skip */
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
