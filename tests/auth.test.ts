import ResetPage from '@/app/auth/forgot-password/page';
import handler from '@/pages/api/trpc/[trpc]';
import { addressKey, clientAddress } from '@/server/auth/rateLimit';
import { generateToken } from '@/lib/generateToken';
import { appRouter } from '@/server/api/root';
import { resetLimit } from '@/server/api/routers/auth';
import { safeRedirect } from '@/lib/safeRedirect';
import { proxy } from '@/proxy';
import bcrypt from 'bcrypt';
import { NextRequest } from 'next/server';
import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { as, asRequest, everythingIn, lastCookie, makeUser, prisma, TestUser, wipe } from './helpers';

let user: TestUser;
let ip = 0;
const from = () => ({ 'x-forwarded-for': `10.0.0.${++ip}` });

beforeAll(async () => {
  await wipe();
  user = await makeUser('someone', { password: bcrypt.hashSync('right password', 4) });
});
const link = (data: object = {}) =>
  prisma.userForgotPassword.create({ data: { id: crypto.randomUUID(), userId: user.id, used: false, ...data } });

describe('signing in', () => {
  it('starts a session in a cookie that scripts cannot read', async () => {
    const caller = await as(null, from());
    await caller.auth.login({ email: user.email, password: 'right password' });
    expect(lastCookie).toMatch(/^mlSessionToken=[A-Za-z0-9]{64};/);
    expect(lastCookie).toContain('HttpOnly');
    expect(lastCookie).toContain('SameSite=Lax');
  });

  it('is Secure in production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    const { sessionCookieOptions } = await import('@/server/auth/session');
    expect(sessionCookieOptions.secure).toBe(true);
    vi.unstubAllEnvs();
  });

  it('says the same for a wrong password and an unknown address', async () => {
    const caller = await as(null, from());
    const wrong = await caller.auth.login({ email: user.email, password: 'no' }).catch(e => e.message);
    const unknown = await caller.auth.login({ email: 'who@secret.example', password: 'no' }).catch(e => e.message);
    expect(wrong).toBe(unknown);
  });

  it('stops an address after ten wrong passwords, and nobody else', async () => {
    const attacker = await as(null, { 'x-forwarded-for': '6.6.6.6' });
    for (let i = 0; i < 10; i++) {
      await expect(attacker.auth.login({ email: user.email, password: 'no' })).rejects.toThrow('Invalid email');
    }
    await expect(attacker.auth.login({ email: user.email, password: 'right password' })).rejects.toThrow('Too many');
    // A made-up address in front doesn't help: the proxy adds the real one at the end.
    const forged = await as(null, { 'x-forwarded-for': '1.2.3.4, 6.6.6.6' });
    await expect(forged.auth.login({ email: user.email, password: 'right password' })).rejects.toThrow('Too many');
    // The account isn't locked for its owner.
    const owner = await as(null, { 'x-forwarded-for': '7.7.7.7' });
    await expect(owner.auth.login({ email: user.email, password: 'right password' })).resolves.toBeTruthy();
  });

  it('stops an address that tries one password on many accounts', async () => {
    const attacker = await as(null, { 'x-forwarded-for': '8.8.8.8' });
    const errors = [];
    for (let i = 0; i < 41; i++) {
      errors.push(await attacker.auth.login({ email: `a${i}@secret.example`, password: 'no' }).catch(e => e.message));
    }
    expect(errors.at(-1)).toContain('Too many');
    expect(errors.at(-2)).toContain('Invalid');
  }, 60_000);

  it('reads the address the proxy saw, one network for IPv6', () => {
    const headers = (value: string) => new Headers({ 'x-forwarded-for': value });
    expect(clientAddress(headers('1.1.1.1, 2.2.2.2'))).toBe('2.2.2.2');
    expect(addressKey(headers('2001:db8:1:2::1'))).toBe(addressKey(headers('2001:0db8:1:2:ffff::9')));
    expect(addressKey(headers('2001:db8:1:2::1'))).not.toBe(addressKey(headers('2001:db8:1:3::1')));
    expect(addressKey(headers('2001:db8::1'))).toBe('2001:db8:0:0');
    expect(addressKey(headers('::ffff:1.2.3.4'))).toBe('::ffff:1.2.3.4');
  });

  it('makes tokens from the system random source', () => {
    const spy = vi.spyOn(Math, 'random');
    const tokens = new Set(Array.from({ length: 1000 }, () => generateToken(64)));
    expect(spy).not.toHaveBeenCalled();
    expect(tokens.size).toBe(1000);
    expect([...tokens].every(t => /^[A-Za-z0-9]{64}$/.test(t))).toBe(true);
    spy.mockRestore();
  });
});

describe('a password reset link', () => {
  beforeEach(() => resetLimit.clear('127.0.0.1'));
  const page = async (id?: string | string[]) => {
    await asRequest(null);
    return ResetPage({ searchParams: Promise.resolve({ id }) }).catch(e => e);
  };

  it('is needed to open the form', async () => {
    await link();
    expect((await page()).to).toBe('/');
    expect((await page('')).to).toBe('/');
    expect((await page(['a', 'b'])).to).toBe('/');
    expect((await page('unknown')).to).toBe('/');
  });

  it('shows the name and nothing else of the person', async () => {
    const shown = everythingIn(await page((await link()).id));
    expect(shown).toContain('someone');
    expect(shown).not.toContain('@secret.example');
    expect(shown).not.toContain('$2b$');
  });

  it('stops working after a day and after it was used, and ends every session', async () => {
    const caller = await as(null);
    const input = { password: 'new password', confirmPassword: 'new password' };
    const old = await link({ createdAt: new Date(Date.now() - 25 * 3600 * 1000) });
    expect((await page(old.id)).to).toBe('/');
    await expect(caller.auth.forgotPassword({ ...input, forgotPasswordId: old.id })).rejects.toThrow('Invalid');

    const fresh = await link();
    await expect(caller.auth.forgotPassword({ password: 'short', confirmPassword: 'short', forgotPasswordId: fresh.id })).rejects.toThrow('at least 8');
    const results = await Promise.allSettled([1, 2, 3].map(() => caller.auth.forgotPassword({ ...input, forgotPasswordId: fresh.id })));
    expect(results.filter(r => r.status === 'fulfilled').length).toBe(1);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    await expect((await as(null, from())).auth.login({ email: user.email, password: 'new password' })).resolves.toBeTruthy();
  });
});

describe('without an account', () => {
  // The list is short on purpose: whoever adds to it decides that a visitor may use it.
  const open = [
    'auth.login', 'auth.signUp', 'auth.forgotPassword',
    'dashboard.getUserByUsername', 'dashboard.getEntriesByUsername',
    'entries.getEntryPage', 'community.getFeed', 'community.getTrending', 'community.getUserActivity',
  ];
  let server: Server, base: string;
  beforeAll(async () => {
    // As Next does it: the path is a parameter, the body is parsed, and there is no request scope for cookies().
    server = createServer(async (req, res) => {
      const url = new URL(req.url!, 'http://x');
      let body = '';
      for await (const chunk of req) body += chunk;
      const query = { ...Object.fromEntries(url.searchParams), trpc: url.pathname.slice(1) };
      await handler(Object.assign(req, { query, body, cookies: {} }) as never, Object.assign(res, {
        status(code: number) { res.statusCode = code; return this; },
        send(value: string) { res.end(value); },
      }) as never);
    });
    await new Promise<void>(done => server.listen(0, done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => void server.close());

  it('every other procedure answers 401, over HTTP and without a stack trace', async () => {
    const procedures = Object.entries(appRouter._def.procedures as unknown as Record<string, { _def: { type: string } }>);
    expect(procedures.length).toBeGreaterThan(30);
    for (const [path, { _def }] of procedures) {
      if (open.includes(path)) continue;
      const mutation = _def.type === 'mutation';
      const response = await fetch(`${base}/${path}`, mutation
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"json":{}}' }
        : {});
      const text = await response.text();
      expect(response.status, path).toBe(401);
      expect(text, path).not.toContain('"stack"');
    }
  });

  it('a wrong question gets no stack trace either', async () => {
    const text = await (await fetch(`${base}/community.getFeed?input=${encodeURIComponent('{"json":{"categories":5}}')}`)).text();
    expect(text).toContain('BAD_REQUEST');
    expect(text).not.toContain('stack');
  });
});

describe('the way back after signing in', () => {
  it('stays on this site', () => {
    for (const evil of ['//evil.example', '/\\evil.example', '/\t/evil.example', '/\n//evil.example', '/%09/../..//evil.example', 'https://evil.example', 'javascript:alert(1)', '', null]) {
      const to = safeRedirect(evil);
      // As a browser would follow it.
      if (to) expect(new URL(to, 'https://medialog.example').origin, String(evil)).toBe('https://medialog.example');
    }
    expect(safeRedirect('/\t/evil.example')).toBeNull();
    expect(safeRedirect('/oauth/authorize?a=1&b=%2F')).toBe('/oauth/authorize?a=1&b=%2F');
  });
});

describe('a session from before December 2026', () => {
  const open = async (cookie: string) =>
    (await proxy(new NextRequest('https://medialog.example/dashboard', { headers: { cookie } }))).cookies;

  it('is exchanged for a new one of the same person until the same day', async () => {
    const expiry = new Date(Date.now() + 90 * 24 * 3600 * 1000);
    expiry.setMilliseconds(0);
    const old = { userId: user.id, token: 'old'.repeat(10), expiry, ipAddress: '', userAgent: 'x', createdAt: new Date('2026-10-01') };
    await prisma.session.create({ data: old });
    const fresh = (await open(`mlSessionToken=${old.token}`)).get('mlSessionToken')!;
    expect(fresh).toMatchObject({ httpOnly: true, sameSite: 'lax' });
    expect(fresh.value).not.toBe(old.token);
    expect(await prisma.session.findFirst({ where: { token: fresh.value } })).toMatchObject({ userId: user.id, expiry });
    const left = (await prisma.session.findFirst({ where: { token: old.token } }))!.expiry!.getTime() - Date.now();
    expect(left).toBeLessThan(11 * 60 * 1000);
    expect(left).toBeGreaterThan(9 * 60 * 1000);
  });

  it('a new one, an unknown one and an embedded one are left alone', async () => {
    const token = 'new'.repeat(10);
    await prisma.session.create({ data: { userId: user.id, token, expiry: null, ipAddress: '', userAgent: 'x', createdAt: new Date('2026-12-28') } });
    expect((await open(`mlSessionToken=${token}`)).get('mlSessionToken')).toBeUndefined();
    expect((await open('mlSessionToken=unknown')).get('mlSessionToken')).toBeUndefined();
    await prisma.session.create({ data: { userId: user.id, token: 'emb', expiry: null, ipAddress: '', userAgent: 'Embedded in X', createdAt: new Date('2026-10-01') } });
    expect((await open('mlSessionToken=emb')).get('mlSessionToken')).toBeUndefined();
  });
});
