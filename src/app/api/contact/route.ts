import { NextResponse } from 'next/server';
import {
  acceptContactMessage,
  listContactMessages,
  publicContactEmail,
} from '@/lib/contact';
import { authorizeEditorialDoor } from '@/lib/editorial/doors';

export const dynamic = 'force-dynamic';

function clientIp(request: Request): string {
  const xf = request.headers.get('x-forwarded-for') || '';
  const real = request.headers.get('x-real-ip') || '';
  const first = xf.split(',')[0]?.trim();
  return first || real || 'unknown';
}

/** Editorial inbox — PIN required. Never public. */
export async function GET(request: Request) {
  const auth = authorizeEditorialDoor(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const items = await listContactMessages();
  return NextResponse.json({
    ok: true,
    to: publicContactEmail(),
    count: items.length,
    messages: items.slice(0, 100),
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const result = await acceptContactMessage({
    topic: body.topic != null ? String(body.topic) : undefined,
    name: body.name != null ? String(body.name) : undefined,
    email: body.email != null ? String(body.email) : undefined,
    body: body.body != null ? String(body.body) : body.message != null ? String(body.message) : undefined,
    honeypot: body.website != null ? String(body.website) : body.company != null ? String(body.company) : undefined,
    ip: clientIp(request),
  });

  if (!result.ok) {
    const status = result.code === 'RATE_LIMIT' ? 429 : 400;
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status },
    );
  }

  return NextResponse.json({
    ok: true,
    id: result.id,
    message: result.message,
    email: publicContactEmail(),
  });
}
