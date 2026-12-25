import { decide } from '@/app/oauth/authorize/actions';
import AuthorizePage from '@/app/oauth/authorize/page';
import EmbedPage from '@/app/embed/user-entry/page';
import { POST as embedRoute } from '@/app/api/v1/embed/route';
import { GET as getEntry, POST as postEntry } from '@/app/api/v1/entry/route';
import { GET as library } from '@/app/api/v1/library/route';
import { GET as me } from '@/app/api/v1/me/route';
import { POST as revoke } from '@/app/api/oauth/revoke/route';
import { POST as token } from '@/app/api/oauth/token/route';
import { sha256 } from '@/server/oauth';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { as, asRequest, everythingIn, logEntry, makeEntry, makeUser, prisma, TestUser, tokenOf, wipe } from './helpers';

const REDIRECT = 'https://app.example/callback';
const verifier = 'v'.repeat(64);
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
const client = { client_id: 'ml_test', client_secret: 'secret' };
let user: TestUser, film: { id: number }, season: { id: number };

const post = (path: string, body: object, auth?: string) =>
  new NextRequest(`https://medialog.example${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', host: 'medialog.example', 'x-forwarded-proto': 'https', ...(auth && { authorization: `Bearer ${auth}` }) },
  });
const get = (path: string, auth: string) =>
  new NextRequest(`https://medialog.example${path}`, { headers: { authorization: `Bearer ${auth}` } });

const authorize = async (decision = 'allow') => {
  await asRequest(user);
  const form = new FormData();
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: client.client_id, redirect_uri: REDIRECT, state: 'st', code_challenge: challenge, code_challenge_method: 'S256', decision })) form.set(k, v);
  const to = await decide(form).catch(e => e.to as string);
  return new URL(to as string);
};
const connect = async () => {
  const code = (await authorize()).searchParams.get('code')!;
  const response = await token(post('/api/oauth/token', { ...client, grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier }));
  return (await response.json()) as { access_token: string; refresh_token: string; token_type: string; expires_in: number; scope: string; user: object };
};

beforeAll(async () => {
  await wipe();
  await prisma.oAuthClient.deleteMany();
  user = await makeUser('person');
  await prisma.oAuthClient.create({ data: { clientId: client.client_id, clientSecretHash: sha256(client.client_secret), name: 'Lilin', redirectUris: REDIRECT } });
  film = await makeEntry({ foreignId: '603', originalTitle: 'A film', length: 136 });
  const collection = await prisma.collection.create({ data: { name: 'Show', foreignId: '65329', posterPath: '', backdropPath: '', category: 'Series' } });
  season = await makeEntry({ category: 'Series', foreignId: '1', collectionId: collection.id, originalTitle: 'Show: Season 1', length: 10 });
});
beforeEach(() => prisma.userEntry.deleteMany());

describe('the OAuth flow of the README', () => {
  it('gives tokens for a code, once, and rotates them', async () => {
    const back = await authorize();
    expect(back.origin + back.pathname).toBe(REDIRECT);
    expect(back.searchParams.get('state')).toBe('st');
    const body = { ...client, grant_type: 'authorization_code', code: back.searchParams.get('code'), redirect_uri: REDIRECT };
    expect((await token(post('/api/oauth/token', { ...body, code_verifier: 'w'.repeat(64) }))).status).toBe(400);
    const first = await (await token(post('/api/oauth/token', { ...body, code_verifier: verifier }))).json();
    expect(first).toMatchObject({ token_type: 'Bearer', expires_in: 2592000, scope: 'library', user: { id: user.id, username: 'person' } });
    expect((await token(post('/api/oauth/token', { ...body, code_verifier: verifier }))).status).toBe(400);
    const second = await (await token(post('/api/oauth/token', { ...client, grant_type: 'refresh_token', refresh_token: first.refresh_token }))).json();
    expect((await me(get('/api/v1/me', first.access_token))).status).toBe(401);
    expect((await me(get('/api/v1/me', second.access_token))).status).toBe(200);
    await revoke(post('/api/oauth/revoke', { ...client, token: second.access_token }));
    expect((await me(get('/api/v1/me', second.access_token))).status).toBe(401);
  });

  it('reports a refusal and a wrong secret', async () => {
    expect((await authorize('deny')).searchParams.get('error')).toBe('access_denied');
    expect((await token(post('/api/oauth/token', { ...client, client_secret: 'no', grant_type: 'refresh_token', refresh_token: 'x' }))).status).toBe(401);
  });
});

describe('API v1', () => {
  it('has the entry of the README, and adds, changes and lists it', async () => {
    const { access_token } = await connect();
    expect(await (await me(get('/api/v1/me', access_token))).json()).toEqual({
      id: user.id, username: 'person', theme: 'neutral', ratingStyle: 'stars', url: 'https://medialog.example/@person',
    });
    expect(await (await getEntry(get('/api/v1/entry?type=movie&tmdbId=603', access_token))).json()).toEqual({ entry: null });
    const saved = await (await postEntry(post('/api/v1/entry', { type: 'movie', tmdbId: 603, status: 'watching', progress: 12 }, access_token))).json();
    expect(Object.keys(saved.entry).sort()).toEqual(
      ['userEntryId', 'entryId', 'type', 'tmdbId', 'season', 'title', 'posterPath', 'backdropPath', 'length', 'status', 'progress', 'rating', 'notes', 'watchedAt', 'updatedAt'].sort()
    );
    expect(saved.entry).toMatchObject({ entryId: film.id, type: 'movie', tmdbId: 603, season: null, title: 'A film', length: 136, status: 'watching', progress: 12, rating: null, notes: '', watchedAt: null });
    const done = await (await postEntry(post('/api/v1/entry', { type: 'tv', tmdbId: 65329, season: 1, progress: 10, rating: 80, notes: 'good' }, access_token))).json();
    expect(done.entry).toMatchObject({ entryId: season.id, type: 'tv', tmdbId: 65329, season: 1, status: 'completed', rating: 80, notes: 'good' });
    expect(done.entry.watchedAt).toBeTruthy();
    const { entries } = await (await library(get('/api/v1/library', access_token))).json();
    expect(entries.length).toBe(2);
  });

  it('takes 0 and null for no rating, and does nothing when nothing changes', async () => {
    const { access_token } = await connect();
    const send = async (body: object) => (await (await postEntry(post('/api/v1/entry', { type: 'movie', tmdbId: 603, ...body }, access_token))).json()).entry;
    await send({ status: 'watching' });
    const first = await send({ rating: 0 });
    expect(first.rating).toBeNull();
    const streak = await prisma.user.findUnique({ where: { id: user.id }, select: { dailyStreakUpdated: true } });
    expect(await send({ rating: 0, status: 'watching', progress: 0, notes: '' })).toEqual(first);
    expect(await prisma.user.findUnique({ where: { id: user.id }, select: { dailyStreakUpdated: true } })).toEqual(streak);
    expect((await send({ rating: 70 })).rating).toBe(70);
    expect((await send({ rating: null })).rating).toBeNull();
  });

  it('leaves something finished finished, on the day it was, and finishes at the end', async () => {
    const { access_token } = await connect();
    const send = async (body: object) => (await (await postEntry(post('/api/v1/entry', { type: 'tv', tmdbId: 65329, season: 1, ...body }, access_token))).json()).entry;
    const watchedAt = new Date('2025-01-05T20:00:00Z');
    const { id } = await logEntry(user, season, { progress: 10, watchedAt });
    expect(await send({ progress: 1 })).toMatchObject({ userEntryId: id, status: 'completed', progress: 1, watchedAt: watchedAt.toISOString() });
    expect(await send({ status: 'watching' })).toMatchObject({ status: 'watching', watchedAt: watchedAt.toISOString() });
    expect(await send({ status: 'watching', progress: 10 })).toMatchObject({ status: 'completed', progress: 10 });
    await prisma.userEntry.update({ where: { id }, data: { status: 'watching' } });
    expect(await send({ status: 'completed', progress: 13 })).toMatchObject({ status: 'completed', progress: 10 });
  });

  it('works on the newest time of a title, also when an old one is added later', async () => {
    const { access_token } = await connect();
    const now = await logEntry(user, film, { status: 'watching', watchedAt: null, progress: 10 });
    await logEntry(user, film, { watchedAt: new Date('2019-01-01'), rating: 40 });
    const { entry } = await (await getEntry(get('/api/v1/entry?type=movie&tmdbId=603', access_token))).json();
    expect(entry).toMatchObject({ userEntryId: now.id, status: 'watching', progress: 10 });
    const { entries } = await (await library(get('/api/v1/library', access_token))).json();
    expect(entries.map((e: { userEntryId: number }) => e.userEntryId)).toEqual([now.id]);
  });

  it('explains what is wrong with a request', async () => {
    const { access_token } = await connect();
    const response = await postEntry(post('/api/v1/entry', { type: 'tv', tmdbId: 65329 }, access_token));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('season is required');
    expect((await getEntry(get('/api/v1/entry?type=movie&tmdbId=603', 'nope'))).status).toBe(401);
  });
});

describe('an app gets no further than its library scope', () => {
  const bearer = (value: string) => ({ authorization: `Bearer ${value}` });

  it('with its access token', async () => {
    const { access_token } = await connect();
    const caller = await as(null, bearer(access_token));
    await expect(caller.settings.setTheme({ theme: 'red' })).rejects.toThrow('UNAUTHORIZED');
    await expect(caller.userEntry.create({ entryId: film.id })).rejects.toThrow('UNAUTHORIZED');
    await expect(caller.account.get()).rejects.toThrow('UNAUTHORIZED');
    await expect(caller.social.follow({ userId: user.id, following: true })).rejects.toThrow('UNAUTHORIZED');
    await asRequest(null, bearer(access_token));
    const form = new FormData();
    for (const [k, v] of Object.entries({ response_type: 'code', client_id: client.client_id, redirect_uri: REDIRECT, decision: 'allow' })) form.set(k, v);
    expect((await decide(form).catch(e => e)).to).toContain('/auth/login');
    // Nor as the cookie.
    await expect((await as(null, { cookie: `mlSessionToken=${access_token}` })).list.mine({})).rejects.toThrow('UNAUTHORIZED');
  });

  it('with the session of its embedded editor', async () => {
    const { access_token } = await connect();
    const { url } = await (await embedRoute(post('/api/v1/embed', { type: 'movie', tmdbId: 603 }, access_token))).json();
    expect(url).toMatch(/^https:\/\/medialog\.example\/embed\/user-entry\?ticket=/);
    const ticket = new URL(url).searchParams.get('ticket')!;
    await asRequest(null);
    const open = async () => everythingIn(await EmbedPage({ searchParams: Promise.resolve({ ticket }) }));
    const page = await open();
    expect(page).not.toContain('@secret.example');
    const session = /embed_\d+_[A-Za-z0-9]+/.exec(page)![0];
    expect(await open()).not.toContain('embed_');

    const mine = (await prisma.userEntry.findFirst({ where: { userId: user.id, entryId: film.id } }))!;
    const other = await logEntry(user, season, { notes: 'other' });
    const caller = await as(null, bearer(session));
    expect((await caller.userEntry.get({ id: { userEntryId: mine.id } }))!.id).toBe(mine.id);
    await caller.userEntry.update({ userEntryId: mine.id, rating: 60 });
    await expect(caller.userEntry.get({ id: { userEntryId: other.id } })).rejects.toThrow('FORBIDDEN');
    await expect(caller.userEntry.get({ id: { entryId: season.id } })).rejects.toThrow('FORBIDDEN');
    await expect(caller.userEntry.update({ userEntryId: other.id, rating: 0 })).rejects.toThrow('FORBIDDEN');
    await expect(caller.userEntry.remove({ userEntryId: other.id })).rejects.toThrow('FORBIDDEN');
    // Nothing but what the editor does. Another time of the title would be an entry this window isn't for.
    await expect(caller.settings.setTheme({ theme: 'red' })).rejects.toThrow('FORBIDDEN');
    await expect(caller.userEntry.create({ entryId: film.id, again: true })).rejects.toThrow('FORBIDDEN');
    await expect(caller.account.get()).rejects.toThrow('FORBIDDEN');
    await expect(caller.list.mine({})).rejects.toThrow('FORBIDDEN');
    await expect(caller.list.create({ name: 'x', entryId: season.id })).rejects.toThrow('FORBIDDEN');
    await expect((await as(null, { cookie: `mlSessionToken=${session}` })).list.mine({})).rejects.toThrow('UNAUTHORIZED');

    await caller.list.create({ name: 'Mine', entryId: film.id });
    expect(await caller.list.mine({ entryId: film.id })).toMatchObject([{ name: 'Mine', has: true }]);

    // Disconnecting the app closes the window it opened.
    await revoke(post('/api/oauth/revoke', { ...client, token: access_token }));
    const others = await prisma.oAuthToken.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } });
    expect(others.count).toBeGreaterThan(0);
    await expect(caller.userEntry.get({ id: { userEntryId: mine.id } })).rejects.toThrow('UNAUTHORIZED');
  });

  it('and the consent page asks who is not signed in to sign in', async () => {
    await asRequest(null);
    const params = { response_type: 'code', client_id: client.client_id, redirect_uri: REDIRECT };
    expect((await AuthorizePage({ searchParams: Promise.resolve(params) }).catch(e => e)).to).toContain('/auth/login?redirect=');
    expect(await tokenOf(user)).toHaveLength(64);
  });
});
