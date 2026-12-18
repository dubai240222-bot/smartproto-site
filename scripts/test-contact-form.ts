/** Contact form validation + inbox write (temp dir, no network). */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'sp-contact-'));
process.env.SMARTPROTO_DATA_DIR = dir;

async function main() {
  const { acceptContactMessage, listContactMessages, publicContactEmail } = await import(
    '../src/lib/contact'
  );

  assert.equal(publicContactEmail(), 'energys1986@gmail.com');

  const bad = await acceptContactMessage({ body: 'hi', email: 'x', ip: '1.1.1.1' });
  assert.equal(bad.ok, false);

  const noMail = await acceptContactMessage({
    body: 'Здравствуйте, есть идея для рубрики.',
    ip: '1.1.1.1',
  });
  assert.equal(noMail.ok, false);

  const honey = await acceptContactMessage({
    body: 'spam body long enough',
    email: 'a@b.co',
    honeypot: 'bot',
    ip: '9.9.9.9',
  });
  assert.equal(honey.ok, true);
  if (honey.ok) assert.equal(honey.id, 'ignored');

  const ok = await acceptContactMessage({
    topic: 'proposal',
    name: 'Иван',
    email: 'reader@example.com',
    body: 'Предлагаю рубрику про носимые датчики.',
    ip: '2.2.2.2',
  });
  assert.equal(ok.ok, true);
  const listed = await listContactMessages();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].email, 'reader@example.com');
  assert.equal(listed[0].topic, 'proposal');

  console.log('ok  contact form');
  rmSync(dir, { recursive: true, force: true });
}

main().catch((err) => {
  rmSync(dir, { recursive: true, force: true });
  console.error(err);
  process.exit(1);
});
