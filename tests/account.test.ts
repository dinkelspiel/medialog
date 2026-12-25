import { GET as avatar } from '@/app/api/avatar/[userId]/[file]/route';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { as, follow, lastCookie, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

let user: TestUser, api: Awaited<ReturnType<typeof as>>;
beforeEach(async () => {
  await wipe();
  user = await makeUser('owner', { password: bcrypt.hashSync('the password', 4) });
  api = await as(user);
});
const otherDevice = () => prisma.session.create({ data: { userId: user.id, token: crypto.randomUUID(), expiry: new Date(Date.now() + 1e9), ipAddress: '', userAgent: 'phone' } });

describe('an account', () => {
  it('logs out for good', async () => {
    await api.account.logOut();
    expect(lastCookie).toMatch(/^mlSessionToken=;.*Expires=Thu, 01 Jan 1970/);
    await expect(api.account.get()).rejects.toThrow('UNAUTHORIZED');
  });

  it('changes its password, which signs out the other devices and not this one', async () => {
    await otherDevice();
    await expect(api.account.setPassword({ password: 'wrong', newPassword: 'a new password' })).rejects.toThrow('isn’t your password');
    await expect(api.account.setPassword({ password: 'the password', newPassword: 'short' })).rejects.toThrow('at least 8');
    expect((await api.account.get()).sessions.length).toBe(2);
    await api.account.setPassword({ password: 'the password', newPassword: 'a new password' });
    expect((await api.account.get()).sessions).toMatchObject([{ current: true }]);
    await expect((await as(null, { 'x-forwarded-for': '9.9.9.9' })).auth.login({ email: user.email, password: 'a new password' })).resolves.toBeTruthy();
  });

  it('changes its email address, to one that is free', async () => {
    const other = await makeUser('other');
    await expect(api.account.setEmail({ email: other.email, password: 'the password' })).rejects.toThrow('Another account');
    await expect(api.account.setEmail({ email: 'nonsense', password: 'the password' })).rejects.toThrow('valid');
    await expect(api.account.setEmail({ email: 'new@secret.example', password: 'no' })).rejects.toThrow('password');
    await api.account.setEmail({ email: 'new@secret.example', password: 'the password' });
    expect((await api.account.get()).email).toBe('new@secret.example');
  });

  it('ends one device or all others, and only its own', async () => {
    const mine = await otherDevice();
    const stranger = await as(await makeUser('stranger'));
    await stranger.account.endSession({ id: mine.id });
    expect((await api.account.get()).sessions.length).toBe(2);
    expect(JSON.stringify(await api.account.get())).not.toContain(mine.token);
    await api.account.endSession({ id: mine.id });
    await otherDevice();
    expect(await api.account.endOtherSessions()).toEqual({ count: 1 });
    expect((await api.account.get()).sessions.length).toBe(1);
  });

  it('gets a picture that is cut to size and says nothing about where it was taken', async () => {
    const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: 'red' } })
      .withExif({ IFD0: { Copyright: 'secret place' } }).jpeg().toBuffer();
    expect(photo.includes('secret place')).toBe(true);
    const { hash } = await api.account.setAvatar({ image: `data:image/jpeg;base64,${photo.toString('base64')}` });
    const get = (userId: number, file: string) => avatar(null as never, { params: Promise.resolve({ userId: String(userId), file }) });
    const response = await get(user.id, `${hash}.webp`);
    const image = Buffer.from(await response.arrayBuffer());
    expect(await sharp(image).metadata()).toMatchObject({ format: 'webp', width: 256, height: 256 });
    expect(image.includes('secret place')).toBe(false);
    expect((await get(user.id, 'another.webp')).status).toBe(404);
    await expect(api.account.setAvatar({ image: `data:image/png;base64,${Buffer.from('not a picture').toString('base64')}` })).rejects.toThrow('can’t be read');
    await expect(api.account.setAvatar({ image: 'data:image/svg+xml;base64,PHN2Zz4=' })).rejects.toThrow('JPEG');
    await api.account.removeAvatar();
    expect((await get(user.id, `${hash}.webp`)).status).toBe(404);
  });

  it('goes with everything of it, and leaves everybody else alone', async () => {
    const other = await makeUser('other');
    const entry = await makeEntry();
    const mine = await logEntry(user, entry);
    const theirs = await logEntry(other, entry);
    await follow(user, other);
    await follow(other, user);
    await api.social.like({ userEntryId: theirs.id, liked: true });
    await (await as(other)).social.comment({ userEntryId: mine.id, body: 'x' });
    await api.list.create({ name: 'x', entryId: entry.id });
    await expect(api.account.delete({ username: 'owner', password: 'no' })).rejects.toThrow('password');
    await expect(api.account.delete({ username: 'other', password: 'the password' })).rejects.toThrow('username');
    await api.account.delete({ username: 'owner', password: 'the password' });
    expect(await prisma.user.findMany({ select: { username: true } })).toEqual([{ username: 'other' }]);
    expect([await prisma.userEntry.count(), await prisma.userEntryLike.count(), await prisma.userEntryComment.count(), await prisma.userList.count(), await prisma.userFollow.count()]).toEqual([1, 0, 0, 0, 0]);
    expect(await prisma.entry.count()).toBe(1);
  });
});
