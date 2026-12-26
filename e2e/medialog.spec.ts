import { APIRequestContext, Browser, expect, Locator, Page, test as base } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { oauthClient, PORT, PROXY_PORT, serverEnv } from './environment';

const FILM = 'The Quiet Harbour', FILM_2 = 'Harbour & Sea #2', SEASON = 'Lighthouse: Season 1', NEXT = 'Lighthouse: Season 2', BOOK = 'A Book of Tides';
const PASSWORD = 'a long password';

/** An address for each test, so that the limits on signing up and in are its own. */
const address = () => `10.${crypto.randomInt(256)}.${crypto.randomInt(256)}.${crypto.randomInt(1, 255)}`;
type Person = { page: Page; name: string; phone: boolean };

const signUp = async (page: Page): Promise<string> => {
  const name = `e2e_${crypto.randomBytes(5).toString('hex')}`;
  await page.goto('/auth/sign-up');
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('Email').fill(`${name}@example.test`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.waitForURL('**/dashboard');
  return name;
};

/** Pages with an error in their console, or an answer of the server that is one, fail. */
const watch = (page: Page) => {
  // Firefox says so when a page is left while Next fetches another ahead of time.
  const allowed = [/Failed to fetch RSC payload/, /Error in input stream/];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  return () => expect(errors.filter(error => !allowed.some(a => a.test(error)))).toEqual([]);
};

const test = base.extend<{ me: Person; other: () => Promise<Person> }>({
  extraHTTPHeaders: async ({}, run) => run({ 'x-forwarded-for': address() }),
  me: async ({ page, viewport }, run) => {
    const quiet = watch(page);
    const name = await signUp(page);
    await run({ page, name, phone: viewport!.width < 1024 });
    quiet();
  },
  other: async ({ browser, contextOptions, viewport }, run) => {
    const opened: { close: () => Promise<void> }[] = [];
    await run(async () => {
      const context = await (browser as Browser).newContext({ ...contextOptions, extraHTTPHeaders: { 'x-forwarded-for': address() } });
      opened.push(context);
      const page = await context.newPage();
      return { page, name: await signUp(page), phone: viewport!.width < 1024 };
    });
    for (const context of opened) await context.close();
  },
});

/** Firefox gives up on an address when the page was just fetching itself anew. A person would press it again. */
const patiently = async (go: () => Promise<unknown>) => {
  try {
    await go();
  } catch (error) {
    if (!String(error).includes('NS_BINDING_ABORTED')) throw error;
    await new Promise(done => setTimeout(done, 1000));
    await go();
  }
};
const visit = (page: Page, address: string) => patiently(() => page.goto(address));
const reload = (page: Page) => patiently(() => page.reload());

const toast = async (page: Page, text: string | RegExp) => {
  await expect(page.locator('[data-sonner-toast]', { hasText: text }).first()).toBeVisible();
  // A message stays for as long as a mouse is on it, over what is under it. A finger doesn't hover.
  await page.mouse.move(0, 0);
};
/** The window of the editor, which is a dialog on a desktop and a sheet on a phone. */
const editor = (page: Page) => page.getByRole('dialog').filter({ has: page.getByRole('tab', { name: 'Status' }) });
const poster = (page: Page, title: string) => page.locator('main').getByRole('button', { name: title, exact: true });
const close = async (page: Page) => {
  // The first may close a menu that is still open in it.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(editor(page)).toHaveCount(0, { timeout: 1000 });
  }).toPass();
};

/** Searches in a window with posters, and presses one. They move when the answer comes: a press at that moment is on none. */
const pick = async (window: Locator, title: string, search = title) => {
  const goes = window.getByRole('button', { name: title === BOOK ? FILM : BOOK, exact: true });
  await expect(goes).toBeVisible();
  await window.getByRole('searchbox').fill(search);
  await expect(goes).toHaveCount(0);
  await window.getByRole('button', { name: title, exact: true }).click();
};

/** Logs a title through the Log window; its editor is open afterwards. */
const log = async ({ page }: Person, title: string, search = title) => {
  await page.getByRole('button', { name: 'Log media' }).first().click();
  const window = page.getByRole('dialog', { name: 'Log media' });
  await pick(window, title, search);
  await expect(editor(page).getByText(title).first()).toBeVisible();
};
const setStatus = async (page: Page, status: string) => {
  await editor(page).getByRole('tab', { name: 'Status' }).click();
  await editor(page).getByRole('button', { name: status, exact: true }).click();
  await expect(editor(page).getByRole('button', { name: status, exact: true })).toHaveAttribute('aria-pressed', 'true');
};
const review = async (page: Page, { stars, notes }: { stars?: number; notes?: string }) => {
  await editor(page).getByRole('tab', { name: 'Review' }).click();
  if (stars) await editor(page).locator(`[data-rating="${stars * 20}"]`).click();
  if (notes !== undefined) await editor(page).getByLabel('Notes').fill(notes);
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await toast(page, /Saved|Completed/);
};
const closeLogWindow = async (page: Page) => {
  await close(page);
  await expect(async () => {
    if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 1000 });
  }).toPass();
};

test('sign up, log out, a wrong password, log in', async ({ me: { page, name, phone } }) => {
  await expect(page.getByText('Nothing here yet')).toBeVisible();
  const cookie = (await page.context().cookies()).find(c => c.name === 'mlSessionToken')!;
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax' });
  if (phone) {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
  } else {
    await page.getByRole('button', { name: name }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
  }
  await page.waitForURL(url => url.pathname === '/');
  expect((await page.context().cookies()).some(c => c.name === 'mlSessionToken')).toBe(false);
  await visit(page, '/dashboard');
  await page.waitForURL('**/auth/login?redirect=/dashboard');
  await page.getByLabel('Email').fill(`${name}@example.test`);
  await page.getByLabel('Password').fill('wrong');
  const answer = page.waitForResponse(/auth\.login/);
  // A wrong password is an answer of 400, which the browser puts in its console: asked for here outside of the page.
  await page.route(/auth\.login/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, status: 200 });
  }, { times: 1 });
  await page.getByRole('button', { name: 'Log in' }).click();
  await answer;
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL('**/dashboard');
});

test('find, log, rate, date, watch again and remove a film', async ({ me }) => {
  const { page } = me;
  await log(me, FILM, 'quiet harb');
  await expect(editor(page).getByRole('button', { name: 'Planning to watch' })).toHaveAttribute('aria-pressed', 'true');
  await editor(page).getByRole('tab', { name: 'Review' }).click();
  await editor(page).locator('[data-rating="90"]').click();
  await expect(editor(page).getByText('4.5', { exact: true })).toBeVisible();
  await expect(editor(page).getByText('Saving marks it as completed.')).toBeVisible();
  await editor(page).getByLabel('Notes').fill('Slow, and worth it.');
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await toast(page, 'Completed');

  // The date, by the month and year lists and the time (the picker that didn't work in Firefox).
  await editor(page).getByLabel('Watched').click();
  await page.getByLabel(/Choose the Year/).selectOption('2023');
  await page.getByLabel(/Choose the Month/).selectOption('0');
  await page.getByRole('button', { name: /January 15th, 2023/ }).click();
  await page.getByLabel('Time').fill('21:30');
  await page.keyboard.press('Escape');
  await expect(editor(page).getByLabel('Watched')).toHaveText('Jan 15, 2023, 21:30');
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await expect(editor(page).getByRole('button', { name: 'Save' })).toBeDisabled();
  await closeLogWindow(page);

  await reload(page);
  await poster(page, FILM).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('Slow, and worth it.');
  await expect(editor(page).getByLabel('Watched')).toHaveText('Jan 15, 2023, 21:30');
  await expect(editor(page).getByRole('slider', { name: 'Rating', exact: true })).toHaveAttribute('aria-valuetext', '4.5 out of 5');

  await editor(page).getByRole('button', { name: 'Watch again' }).click();
  await toast(page, 'Logged again');
  const times = editor(page).getByRole('group', { name: 'The times you logged it' });
  await expect(times.getByRole('button')).toHaveCount(2);
  await expect(editor(page).getByLabel('Notes')).toHaveValue('');
  await times.getByRole('button', { name: /1st time/ }).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('Slow, and worth it.');
  await times.getByRole('button', { name: /2nd time/ }).click();

  for (const left of [1, 0]) {
    await editor(page).getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByRole('dialog', { name: /^Remove/ }).getByRole('button', { name: 'Remove' }).click();
    await toast(page, 'Removed from your library');
    if (left) {
      await expect(editor(page)).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      await poster(page, FILM).click();
      await expect(editor(page).getByLabel('Notes')).toHaveValue('Slow, and worth it.');
    }
  }
  await expect(page.getByText('Nothing here yet')).toBeVisible();
});

test('Continue: an episode a tap, undo, the end, the next season', async ({ me }) => {
  const { page } = me;
  await log(me, SEASON, 'lighthouse');
  await setStatus(page, 'Watching');
  await closeLogWindow(page);
  const shelf = page.locator('section', { has: page.getByRole('heading', { name: /^Continue/ }) });
  await expect(shelf.getByText('Not begun yet')).toBeVisible();
  // Two quick taps are two episodes.
  await shelf.getByRole('button', { name: /^Episode 1/ }).click();
  await shelf.getByRole('button', { name: /^Episode 2/ }).click();
  await expect(shelf.getByText('Episode 2 of 3')).toBeVisible();
  await expect.poll(async () => (await page.request.get('/api/export?format=json')).text()).toMatch(/"progress":\s*2/);
  await reload(page);
  await expect(shelf.getByText('Episode 2 of 3')).toBeVisible();

  await shelf.getByRole('button', { name: /^Last episode/ }).click();
  await expect(editor(page).getByRole('tab', { name: 'Review' })).toHaveAttribute('aria-selected', 'true');
  await page.locator('[data-sonner-toast]').getByRole('button', { name: 'Undo' }).click();
  await toast(page, 'Taken back');
  await close(page);
  await expect(shelf.getByText('Episode 2 of 3')).toBeVisible();

  await shelf.getByRole('button', { name: /^Last episode/ }).click();
  await expect(editor(page)).toBeVisible();
  await review(page, { stars: 5 });
  await close(page);
  await expect(shelf.getByText('Next season')).toBeVisible();
  await shelf.getByRole('button', { name: `Start ${NEXT}` }).click();
  await expect(shelf.getByText('Not begun yet')).toBeVisible();

  // A book, by its page.
  await log(me, BOOK, 'tides');
  await setStatus(page, 'Reading');
  await closeLogWindow(page);
  await shelf.getByLabel(/Page you are at/).fill('75');
  await shelf.getByRole('button', { name: 'Save' }).click();
  await expect(shelf.getByText('Page 75 of 240')).toBeVisible();
});

test('the editor stays in its place when something in it is brought into view', async ({ me }) => {
  const { page } = me;
  await log(me, FILM);
  // As focus does while the sheet still slides in: nothing outside of the parts that scroll may move.
  const moved = await editor(page).evaluate(dialog => {
    dialog.scrollTop = 200;
    return dialog.scrollTop;
  });
  expect(moved).toBe(0);
});

test('the next episode is never the last one again, however the taps fall', async ({ me }) => {
  const { page } = me;
  await log(me, SEASON, 'lighthouse');
  await setStatus(page, 'Watching');
  await closeLogWindow(page);
  const button = page.locator('section', { has: page.getByRole('heading', { name: /^Continue/ }) }).locator('article button').last();
  await expect(button).toHaveText(/^Episode 1/);
  // What the button says at every change of the page, also for a moment that nobody can see.
  await button.evaluate(node => {
    const said: string[] = [];
    Object.assign(globalThis, { said });
    new MutationObserver(() => said.push(/^(Episode \d+|Last episode)/.exec(node.textContent!)?.[0] ?? '')).observe(node, { childList: true, subtree: true, characterData: true });
  });
  await button.click();
  await expect(button).toHaveText(/^Episode 2/);
  await expect.poll(async () => (await page.request.get('/api/export?format=json')).text()).toMatch(/"progress":\s*1\b/);
  await page.waitForLoadState('networkidle');
  const said = await page.evaluate(() => (globalThis as unknown as { said: string[] }).said);
  expect(said).not.toContain('Episode 1');
});

test('a message says what was taken back, and offers no undo of something before', async ({ me }) => {
  const { page } = me;
  // Logging a title has a message of its own, which is not the one meant here.
  const undo = page.locator('[data-sonner-toast]').getByRole('button', { name: 'Undo' });
  const takenBack = page.locator('[data-sonner-toast]', { hasText: 'Taken back' });
  await log(me, FILM);
  await setStatus(page, 'Paused');
  await undo.click();
  await expect(takenBack).toBeVisible();
  // Longer than a message takes to close.
  await page.waitForTimeout(500);
  await expect(takenBack).toBeVisible();
  await expect(undo).toHaveCount(0);
  await setStatus(page, 'Paused');
  await expect(undo).toBeVisible();
  await review(page, { notes: 'Written right after' });
  await expect(editor(page).getByRole('button', { name: 'Save' })).toBeDisabled();
  await expect(undo).toHaveCount(0, { timeout: 1000 });
});

test('a review that was not saved is asked about, and kept', async ({ me }) => {
  const { page } = me;
  await log(me, FILM);
  await editor(page).getByRole('tab', { name: 'Review' }).click();
  await editor(page).getByLabel('Notes').fill('Half a thought');
  await reload(page);
  await poster(page, FILM).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('Half a thought');
  await expect(editor(page).getByText('Not saved last time.')).toBeVisible();
  await page.keyboard.press('Escape');
  const asks = page.getByRole('dialog', { name: 'Save your review?' });
  await asks.getByRole('button', { name: 'Don’t save' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await poster(page, FILM).click();
  await editor(page).getByRole('tab', { name: 'Review' }).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('');
  await editor(page).getByLabel('Notes').fill('A whole one');
  await page.keyboard.press('Escape');
  await asks.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await poster(page, FILM).click();
  await editor(page).getByRole('tab', { name: 'Review' }).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('A whole one');
});

test('a list: made, filled, put in order, emptied and deleted', async ({ me }) => {
  const { page, name } = me;
  await log(me, FILM);
  await closeLogWindow(page);
  await visit(page, `/@${name}`);
  await page.getByRole('button', { name: 'New list' }).click();
  await page.getByLabel('Name').fill('By the sea');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.waitForURL(/\/lists\/\d+$/);

  const titles = page.locator('main [data-slot=poster]');
  // The first is in the library already, which used to open its editor instead.
  for (const [i, title] of [FILM, BOOK, SEASON].entries()) {
    await page.getByRole('button', { name: 'Add media' }).click();
    const window = page.getByRole('dialog', { name: 'Add to By the sea' });
    await pick(window, title);
    await expect(titles).toHaveCount(i + 1);
  }
  await page.getByRole('button', { name: `Change ${SEASON}` }).click();
  await page.getByRole('menuitem', { name: 'Move to the start' }).click();
  await expect(titles.first()).toContainText(SEASON);
  await expect(async () => {
    await reload(page);
    await expect(titles.first()).toContainText(SEASON, { timeout: 1000 });
  }).toPass();
  await page.getByRole('button', { name: `Change ${FILM}` }).click();
  await page.getByRole('menuitem', { name: 'Move later' }).click();
  await expect(titles.nth(2)).toContainText(FILM);
  await page.getByRole('button', { name: `Change ${BOOK}` }).click();
  await page.getByRole('menuitem', { name: 'Remove from list' }).click();
  await expect(titles).toHaveCount(2);

  await page.getByLabel('List description').fill('Salt');
  await page.getByLabel('List description').blur();
  await toast(page, 'Description saved');
  await page.getByLabel('List description').fill('');
  await page.getByLabel('List description').blur();
  await page.waitForTimeout(500);
  await reload(page);
  await expect(page.getByLabel('List description')).toHaveValue('');

  await page.getByRole('button', { name: 'List settings' }).click();
  await page.getByRole('button', { name: 'Delete list' }).click();
  await page.getByRole('button', { name: 'Delete it' }).click();
  await page.waitForURL(`**/@${name}`);
  await expect(page.getByText('No lists yet.')).toBeVisible();
});

test('friends: follow, a review for them alone, like, comment, bell, private', async ({ me, other }) => {
  const friend = await other();
  const { page } = me;
  await log(me, FILM);
  await editor(page).getByRole('button', { name: /Public/ }).click();
  await page.getByRole('menuitemradio', { name: /Friends/ }).click();
  await expect(editor(page).getByRole('button', { name: /Friends/ })).toBeVisible();
  await review(page, { stars: 4, notes: 'Only for friends.' });
  await closeLogWindow(page);

  // They follow me, which gives them nothing to see yet.
  await visit(friend.page, '/community/people');
  await friend.page.getByRole('searchbox').fill(me.name);
  await friend.page.getByRole('button', { name: `Follow ${me.name}` }).click();
  await toast(friend.page, `You follow ${me.name}`);
  await visit(friend.page, '/community/feed');
  await expect(friend.page.getByText('No activity yet')).toBeVisible();

  // The bell says so, and I follow back from it.
  await visit(page, '/notifications');
  await expect(page.getByText(`${friend.name} follows you`)).toBeVisible();
  await page.locator('main').getByRole('button', { name: `Follow ${friend.name}` }).click();
  await toast(page, `You follow ${friend.name}`);

  await friend.page.reload();
  const row = friend.page.getByRole('article').filter({ hasText: FILM });
  await expect(row).toContainText('completed and reviewed');
  await expect(row).toContainText('Only for friends.');
  await row.getByRole('button', { name: 'Like' }).click();
  await expect(row.getByRole('button', { name: /1\s*like/ })).toHaveAttribute('aria-pressed', 'true');
  await row.getByRole('link', { name: 'Comment' }).click();
  await friend.page.getByLabel('Your comment').fill('Same here');
  await friend.page.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(friend.page.getByRole('listitem').filter({ hasText: 'Same here' })).toBeVisible();
  const logAddress = friend.page.url();

  // It stands on the title's page too, in Discover, and with the friends there.
  await visit(friend.page, '/discover');
  await expect(friend.page.getByRole('heading', { name: 'Loved by people you follow' })).toBeVisible();
  await friend.page.locator('section', { hasText: 'Loved by people you follow' }).getByRole('link', { name: FILM }).first().click();
  const window = friend.page.getByRole('dialog');
  await expect(window.getByRole('heading', { name: /People you follow/ })).toBeVisible();
  await expect(window.getByText('Only for friends.')).toBeVisible();

  await visit(page, '/dashboard');
  await expect(page.getByText(/Notifications, 2 new/).first()).toBeAttached();
  if (me.phone) await page.getByRole('link', { name: /Notifications/ }).click();
  else await page.getByRole('button', { name: /Notifications/ }).click();
  await expect(page.getByText('“Same here”')).toBeVisible();
  await page.getByRole('link', { name: new RegExp(`${friend.name} commented on`) }).click();
  await page.waitForURL(/\/log\/\d+$/);
  await expect(page.getByText('Same here')).toBeVisible();

  // Now it is nobody's business any more.
  await visit(page, '/dashboard');
  await poster(page, FILM).click();
  await editor(page).getByRole('button', { name: /Friends/ }).click();
  await page.getByRole('menuitemradio', { name: /Private/ }).click();
  await toast(page, 'Saved');
  await visit(friend.page, logAddress);
  await expect(friend.page.getByText('Nothing here', { exact: true })).toBeVisible();
  await visit(friend.page, '/community/feed');
  await expect(friend.page.getByText('No activity yet')).toBeVisible();
});

test('a title: its window, Back, its own page, and for a visitor', async ({ me, browser }) => {
  const { page } = me;
  const words = `For everyone to read, says ${me.name}.`;
  await log(me, SEASON);
  await review(page, { stars: 3, notes: words });
  await closeLogWindow(page);
  await visit(page, '/discover');
  await page.locator('main').getByRole('link', { name: SEASON }).first().click();
  const window = page.getByRole('dialog', { name: 'Title' });
  await expect(window.getByRole('heading', { level: 1 })).toContainText(SEASON);
  await expect(page).toHaveURL(/\/entry\/\d+-lighthouse-season-1$/);
  const titleAddress = page.url();
  await window.getByRole('link', { name: 'Season 2' }).click();
  await expect(window.getByRole('heading', { level: 1 })).toContainText(NEXT);
  await page.goBack();
  await expect(window.getByRole('heading', { level: 1 })).toContainText(SEASON);
  await page.goBack();
  await expect(window).toHaveCount(0);
  await expect(page).toHaveURL(/\/discover$/);

  // A link in the window leads out of it, and Back into it again.
  await page.goForward();
  await expect(window.getByText(words)).toBeVisible();
  await window.getByRole('link', { name: me.name }).first().click();
  await page.waitForURL(`**/@${me.name}`);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await expect(window.getByRole('heading', { level: 1 })).toContainText(SEASON);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/discover$/);

  // Reloaded with the window open, the title is a page of its own, and what is done there shows.
  await page.locator('main').getByRole('link', { name: BOOK }).first().click();
  await expect(window).toBeVisible();
  await reload(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('main').getByRole('button', { name: 'Want to read' }).click();
  await expect(page.locator('main').getByRole('button', { name: 'Planning to read' })).toBeVisible();

  await visit(page, titleAddress);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main').getByText(words)).toBeVisible();
  await expect(page.locator('main').getByText('Drama')).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  const quiet = watch(visitor);
  await visit(visitor, titleAddress);
  await expect(visitor.getByText(words)).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Log it on Medialog' })).toBeVisible();
  expect(await visitor.locator('meta[property="og:title"]').getAttribute('content')).toBe(`${SEASON} (2020)`);
  await visit(visitor, '/entry/999999-nothing');
  await expect(visitor.getByText('Title not found')).toBeVisible();
  await visit(visitor, '/discover');
  await visitor.waitForURL('**/auth/login?redirect=/discover');
  quiet();
});

test('bring a history, undo it, and take everything along', async ({ me }) => {
  const { page } = me;
  const diary = [
    'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date,Review',
    `2024-02-02,${FILM},2019,https://boxd.it/a,4.5,,,2024-02-01,"Good, ""really"" good"`,
    `2024-03-02,${FILM_2},2021,https://boxd.it/b,3,,,2023-03-01,`,
  ].join('\n');
  await visit(page, '/import');
  const upload = () => page.locator('input[type=file]').setInputFiles({ name: 'reviews.csv', mimeType: 'text/csv', buffer: Buffer.from(diary) });
  await upload();
  await expect(page.getByText(/2 (films|entries|titles)/i).first()).toBeVisible();
  await page.getByRole('button', { name: /^Import/ }).last().click();
  await expect(page.getByRole('button', { name: /Undo/ }).first()).toBeVisible();
  await visit(page, '/dashboard');
  await poster(page, FILM).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('Good, "really" good');
  await close(page);

  const download = page.waitForEvent('download');
  await page.evaluate(() => {
    const link = Object.assign(document.createElement('a'), { href: '/api/export?format=json', download: '' });
    document.body.append(link);
    link.click();
  });
  const exported = readFileSync(await (await download).path(), 'utf8');
  expect(exported).toContain(FILM);
  expect(exported).toContain('really');

  await visit(page, `/@${me.name}/year/2024`);
  await expect(page.getByText('2024').first()).toBeVisible();
  await expect(page.getByRole('link', { name: FILM }).first()).toBeVisible();
  const compared = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Next to 2023' }) });
  await expect(compared).toContainText('as many as in 2023');

  await visit(page, '/import');
  await page.getByRole('button', { name: /Undo/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /Undo|Remove/ }).click();
  await expect(page.getByText(/2 entries removed/)).toBeVisible();
  await visit(page, '/dashboard');
  await expect(page.getByText('Nothing here yet')).toBeVisible();
});

test('settings: a picture, a line, the password, and the end of the account', async ({ me: { page, name, phone } }) => {
  const open = async () => {
    if (phone) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Settings' }).click();
    } else {
      await page.getByRole('button', { name }).click();
      await page.getByRole('menuitem', { name: 'Settings' }).click();
    }
  };
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const go = (section: string) => settings.getByRole('tab', { name: section }).click();
  await open();
  await go('Profile');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await settings.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(settings.locator('img[src^="/api/avatar/"]').first()).toBeVisible();
  await settings.getByLabel(/line|about/i).first().fill('Films by the sea');
  await settings.getByRole('button', { name: 'Save' }).first().click();
  await expect(page.locator('[data-sonner-toast]').first()).toBeVisible();
  await go('Account');
  await settings.getByLabel('Current password').fill(PASSWORD);
  await settings.getByLabel('New password').fill('another long password');
  await settings.getByRole('button', { name: /Change password/ }).click();
  await toast(page, /password/i);
  await visit(page, `/@${name}`);
  await expect(page.getByText('Films by the sea')).toBeVisible();
  await expect(page.locator('main img[src^="/api/avatar/"]:visible').first()).toBeVisible();

  await open();
  await go('Account');
  await settings.getByRole('button', { name: /Delete/ }).click();
  const last = page.getByRole('dialog', { name: /Delete/ });
  await last.getByLabel(/username/i).fill(name);
  await last.getByLabel(/password/i).fill('another long password');
  await last.getByRole('button', { name: /Delete/ }).click();
  await page.waitForURL(url => url.pathname === '/');
  await visit(page, `/@${name}`);
  await expect(page.getByText('User not found')).toBeVisible();
});

const openSettings = async ({ page, name, phone }: Person, section: string) => {
  if (phone) {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
  } else {
    await page.getByRole('button', { name }).click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
  }
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('tab', { name: section }).click();
  return settings;
};

test('an account: a new address, another device, who sees new entries, a forgotten password', async ({ me, other }) => {
  const { page, name } = me;
  const second = (await other()).page;
  const logIn = async (email: string, password: string) => {
    await second.context().clearCookies();
    await visit(second, '/auth/login');
    await second.getByLabel('Email').fill(email);
    await second.getByLabel('Password').fill(password);
    await second.getByRole('button', { name: 'Log in' }).click();
    await second.waitForURL('**/dashboard');
  };

  let settings = await openSettings(me, 'Account');
  await settings.getByLabel('Email address').fill(`new_${name}@example.test`);
  await settings.getByLabel('Your password', { exact: true }).fill(PASSWORD);
  await settings.getByRole('button', { name: 'Change email' }).click();
  await toast(page, 'Email changed');
  await settings.getByRole('radio', { name: /Private/ }).click();
  await toast(page, 'Saved for what you log from now on');
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  // On a phone the menu it was opened from is under it.
  if (me.phone) await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await log(me, FILM);
  await expect(editor(page).getByRole('button', { name: /^Private/ })).toBeVisible();
  await closeLogWindow(page);

  // The new address gets another device in, and this one can put it out again.
  await logIn(`new_${name}@example.test`, PASSWORD);
  await visit(page, '/dashboard');
  settings = await openSettings(me, 'Devices and apps');
  await settings.getByRole('button', { name: /^Sign out .*, signed in/ }).click();
  await toast(page, 'Device signed out');
  await expect(settings.getByRole('button', { name: /^Sign out/ })).toHaveCount(0);
  await visit(second, '/dashboard');
  await second.waitForURL(/\/auth\/login/);

  // The owner makes a link with one command. It works once, and puts everything else out.
  const said = execFileSync('node_modules/.bin/tsx', ['cli/cli.ts', 'reset-link', name, '--url', `http://localhost:${PORT}`], { env: { ...process.env, ...serverEnv() } }).toString();
  const link = /http\S+/.exec(said)![0];
  await visit(second, link);
  await second.getByLabel('New password', { exact: true }).fill('remembered this time');
  await second.getByLabel('Confirm new password').fill('remembered this time');
  await second.getByRole('button', { name: /password/i }).click();
  await second.waitForURL(/\/auth\/login/);
  await visit(second, link);
  await expect(second.getByLabel('Confirm new password')).toHaveCount(0);
  await logIn(`new_${name}@example.test`, 'remembered this time');
  await visit(page, '/dashboard');
  await page.waitForURL(/\/auth\/login/);
});

test('friends: the same watchlist, a review folded away, and an activity taken back', async ({ me, other }) => {
  const friend = await other();
  const { page } = me;
  const activity = (name: string) => page.getByRole('article').filter({ hasText: name });
  await log(friend, FILM_2, 'harbour');
  await closeLogWindow(friend.page);
  await log(friend, SEASON, 'lighthouse');
  await review(friend.page, { stars: 3, notes: 'The keeper did it.' });
  await closeLogWindow(friend.page);

  await visit(page, '/community/people');
  await page.getByRole('searchbox').fill(friend.name);
  await page.getByRole('button', { name: `Follow ${friend.name}` }).click();
  await toast(page, `You follow ${friend.name}`);
  await visit(page, '/dashboard');
  await log(me, FILM_2, 'harbour');
  await closeLogWindow(page);
  await log(me, SEASON, 'lighthouse');
  await setStatus(page, 'Watching');
  await closeLogWindow(page);

  await visit(page, '/discover');
  const together = page.locator('section').filter({ has: page.getByRole('heading', { name: 'On your watchlist and theirs' }) });
  await expect(together.getByRole('link', { name: FILM_2 }).first()).toBeVisible();
  await expect(together.getByText(`With ${friend.name}`)).toBeVisible();

  await visit(page, '/community/feed');
  const theirs = activity(SEASON).filter({ hasText: friend.name });
  await expect(theirs).toContainText('You are in the middle of this.');
  await expect(theirs).not.toContainText('The keeper did it.');
  await theirs.getByRole('button', { name: 'Show the review' }).click();
  await expect(theirs).toContainText('The keeper did it.');
  await expect(theirs.getByRole('button', { name: /^More about/ })).toHaveCount(0);

  const mine = activity(SEASON).filter({ hasText: me.name });
  await mine.hover();
  await mine.getByRole('button', { name: `More about ${SEASON}` }).click();
  await page.getByRole('menuitem', { name: 'Remove from activity' }).click();
  await toast(page, 'Removed from your activity');
  await expect(mine).toHaveCount(0);
  await reload(page);
  await expect(theirs).toBeVisible();
  await expect(mine).toHaveCount(0);
});

test('an entry: begun, finished, a rating taken away, and what is typed while it is saved', async ({ me }) => {
  const { page } = me;
  await log(me, SEASON, 'lighthouse');
  await setStatus(page, 'Watching');
  await expect(editor(page).getByText(/Started \w+ \d+, \d+$/)).toBeVisible();
  await setStatus(page, 'Completed');
  await editor(page).getByRole('tab', { name: 'Status' }).click();
  await expect(editor(page).getByText(/Started .* \| Finished /)).toBeVisible();

  await review(page, { stars: 2, notes: 'One' });
  await editor(page).getByRole('button', { name: 'Remove the rating' }).click();
  await expect(editor(page).getByText('Not rated')).toBeVisible();
  // A slow server: there is time to go on writing.
  let slow = () => {};
  const waiting = new Promise<void>(done => (slow = done));
  await page.route(/userEntry\.update/, async route => {
    await waiting;
    await route.continue();
  }, { times: 1 });
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await editor(page).getByLabel('Notes').fill('One, and more');
  const saved = page.waitForResponse(/userEntry\.update/);
  slow();
  await saved;
  await expect(editor(page).getByRole('button', { name: 'Save' })).toBeEnabled();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('One, and more');
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await expect(editor(page).getByRole('button', { name: 'Save' })).toBeDisabled();
  await closeLogWindow(page);
  await reload(page);
  await poster(page, SEASON).click();
  await expect(editor(page).getByLabel('Notes')).toHaveValue('One, and more');
  await expect(editor(page).getByText('Not rated')).toBeVisible();
  await close(page);

  // Rating what was only planned completes it. Taking that back would leave the rating behind, so it isn't offered.
  await log(me, FILM);
  await review(page, { stars: 4 });
  await toast(page, 'Completed');
  await expect(page.locator('[data-sonner-toast]').getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('a category switched off, and the next person in the same tab', async ({ me }) => {
  const { page, phone } = me;
  const heading = page.getByRole('heading', { name: /^Continue/ });
  const toggle = async (category: string) => {
    if (phone) await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: category, exact: true }).click();
    if (phone) await page.keyboard.press('Escape');
  };
  await toggle('Books');
  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await toggle('Books');
  await log(me, SEASON, 'lighthouse');
  await setStatus(page, 'Watching');
  await closeLogWindow(page);
  await expect(heading).toBeVisible();
  await toggle('Books');
  await expect(poster(page, SEASON).first()).toBeVisible();
  await expect(heading).toBeVisible();
  await toggle('TV series');
  await expect(heading).toHaveCount(0);
  await expect(page.getByText('Nothing in these categories')).toBeVisible();
  await toggle('TV series');

  if (phone) {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
  } else {
    await page.getByRole('button', { name: me.name }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
  }
  await page.waitForURL(url => url.pathname === '/');
  await signUp(page);
  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await expect(page.getByText(SEASON)).toHaveCount(0);
});

test('a challenge on a list, a table of everything, and a place on the home screen', async ({ me }) => {
  const { page, name } = me;
  await log(me, FILM);
  await review(page, { stars: 4, notes: 'Quotes "and", commas' });
  await closeLogWindow(page);
  await visit(page, `/@${name}`);
  await page.getByRole('button', { name: 'New list' }).click();
  await page.getByLabel('Name').fill('By the sea');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.waitForURL(/\/lists\/\d+$/);
  await page.getByRole('button', { name: 'Add media' }).click();
  await pick(page.getByRole('dialog', { name: 'Add to By the sea' }), FILM);
  await expect(page.locator('main [data-slot=poster]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Add a challenge' }).click();
  const form = page.getByRole('dialog', { name: 'Add a challenge' });
  await form.getByLabel('Name').fill('Before spring');
  const pickDay = async (field: string, year: string) => {
    await form.getByLabel(field, { exact: true }).click();
    await page.getByLabel(/Choose the Year/).selectOption(year);
    await page.getByLabel(/Choose the Month/).selectOption('0');
    await page.getByRole('button', { name: new RegExp(`January 15th, ${year}`) }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel(/Choose the Year/)).toHaveCount(0);
    await expect(form.getByLabel(field, { exact: true })).toContainText(`Jan 15, ${year}`);
  };
  const year = new Date().getFullYear();
  await pickDay('From', String(year - 1));
  await pickDay('To', String(year + 1));
  await form.getByRole('button', { name: 'Add challenge' }).click();
  await toast(page, 'Challenge created');
  await expect(page.getByText('Running').first()).toBeVisible();
  await expect(page.getByText(/1 of 1|100\s?%/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Edit Before spring' }).click();
  await page.getByRole('button', { name: 'Delete challenge' }).click();
  await toast(page, 'Challenge deleted');
  await expect(page.getByText('Before spring')).toHaveCount(0);

  const settings = await openSettings(me, 'Your data');
  const download = page.waitForEvent('download');
  await settings.getByRole('link', { name: 'Download CSV' }).click();
  const table = readFileSync(await (await download).path(), 'utf8');
  expect(table).toContain(FILM);
  expect(table).toContain('"Quotes ""and"", commas"');

  const address = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await page.request.get(address!)).json();
  expect(manifest).toMatchObject({ name: 'Medialog', display: 'standalone', start_url: '/dashboard' });
  for (const icon of manifest.icons) {
    const picture = await page.request.get(icon.src);
    expect([picture.status(), picture.headers()['content-type']]).toEqual([200, 'image/png']);
  }
});

type Shared = { files: { name: string; type: string; size: number; head: number[] }[]; text?: string; url?: string; title?: string };
/** Puts a share sheet in the browser that writes down what it is given, and a clipboard that does so as well. */
const listen = (page: Page, able: { files: boolean }) =>
  page.addInitScript(({ files }) => {
    const shared: unknown[] = [], copied: unknown[] = [];
    Object.assign(globalThis, { shared, copied });
    const look = async (file: Blob & { name?: string }) => ({
      name: file.name ?? '', type: file.type, size: file.size, head: [...new Uint8Array(await file.slice(0, 24).arrayBuffer())],
    });
    const put = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, value });
    put(Navigator.prototype, 'canShare', (data: { files?: File[] }) => files || !data.files);
    put(Navigator.prototype, 'share', async (data: { files?: File[] }) => {
      if (!navigator.userActivation.isActive) throw new DOMException('no tap', 'NotAllowedError');
      shared.push({ ...data, files: await Promise.all((data.files ?? []).map(look)) });
    });
    const write = Clipboard.prototype.write;
    put(Clipboard.prototype, 'write', async function (this: Clipboard, items: ClipboardItem[]) {
      const blob = await items[0]!.getType('image/png');
      await write.call(this, items);
      copied.push(await look(blob));
    });
    const writeText = Clipboard.prototype.writeText;
    put(Clipboard.prototype, 'writeText', async function (this: Clipboard, text: string) {
      await writeText.call(this, text);
      copied.push(text);
    });
  }, able);
const noted = <T>(page: Page, what: 'shared' | 'copied') => page.evaluate(name => (globalThis as unknown as Record<string, unknown>)[name], what) as Promise<T>;
/** The first bytes of a PNG, with its size in them. */
const isPicture = (head: number[], size = [1080, 1350]) => {
  const bytes = Buffer.from(head);
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual(size);
};
const YEAR = new Date().getFullYear();
const yearOf = (name: string) => `/@${name}/year/${YEAR}`;
const wrapped = (name: string) => `This is my Medialog wrapped for ${YEAR}. See more: http://localhost:${PORT}${yearOf(name)}`;
const finish = async (me: Person, stars: number) => {
  await log(me, FILM);
  await review(me.page, { stars });
  await closeLogWindow(me.page);
};

test('your year on a phone: one tap shares the message, and a button has the picture', async ({ me, other }) => {
  const { page, name, phone } = me;
  test.skip(!phone, 'a computer has the window');
  await finish(me, 4);
  await listen(page, { files: true });
  // No picture ever arrives, and Share works.
  await page.route(/\/api\/year\//, () => {});
  await visit(page, yearOf(name));
  await page.getByRole('button', { name: 'Share' }).first().click();
  await expect.poll(() => noted<Shared[]>(page, 'shared')).toEqual([{ files: [], text: wrapped(name) }]);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The page has the card drawn, for the chat app that asks for it once.
  await page.unroute(/\/api\/year\//);
  const card = page.waitForResponse(/card\.png/);
  await reload(page);
  expect([(await card).request().method(), (await card).status()]).toEqual(['HEAD', 200]);

  await page.getByRole('button', { name: 'Picture' }).first().click();
  const window = page.getByRole('dialog', { name: `Share your ${YEAR}` });
  await expect(window.getByRole('img', { name: `${name}’s ${YEAR}` })).toBeVisible();
  await window.getByRole('button', { name: 'Share picture' }).click();
  await expect.poll(async () => (await noted<Shared[]>(page, 'shared')).length).toBe(1);
  const [given] = await noted<Shared[]>(page, 'shared');
  expect(Object.keys(given!)).toEqual(['files']);
  expect(given!.files).toMatchObject([{ name: `medialog-${name}-${YEAR}.png`, type: 'image/png' }]);
  isPicture(given!.files[0]!.head);
  await expect(window.getByRole('link', { name: 'Download PNG' })).toBeVisible();
  await expect(window.getByRole('button', { name: 'Copy picture' })).toBeEnabled();

  // Somebody else's year is an address, as it was.
  const friend = await other();
  await listen(friend.page, { files: true });
  await visit(friend.page, yearOf(name));
  await expect(friend.page.getByRole('button', { name: 'Picture' })).toHaveCount(0);
  await friend.page.getByRole('button', { name: 'Share' }).first().click();
  await expect.poll(() => noted<Shared[]>(friend.page, 'shared')).toEqual([{ files: [], title: `${name}’s ${YEAR}`, url: `http://localhost:${PORT}${yearOf(name)}` }]);
});

test('your year in the window: the message, and the picture to copy and download', async ({ me, other, browserName }) => {
  const { page, name, phone } = me;
  if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await finish(me, 4);
  await listen(page, { files: false });
  await visit(page, yearOf(name));
  // On a computer Share opens it, on a phone the button beside it, here one whose browser can't share files.
  const button = page.getByRole('button', { name: phone ? 'Picture' : 'Share' }).first();
  await button.focus();
  await page.keyboard.press('Enter');
  const window = page.getByRole('dialog', { name: `Share your ${YEAR}` });
  await expect(window.getByText('The link shows a picture of your year by itself')).toBeVisible();
  await expect(window.getByText(wrapped(name))).toBeVisible();
  // The main one is coral.
  const isMain = (label: string) => expect(window.getByRole('button', { name: label })).toHaveClass(/bg-action /);
  await isMain(phone ? 'Copy picture' : 'Copy message');
  await window.getByRole('button', { name: 'Copy message' }).click();
  await toast(page, 'Message copied');

  await expect(window.getByRole('img', { name: `${name}’s ${YEAR}` })).toBeVisible();
  await expect.poll(() => window.getByRole('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(1080);
  await expect(window.getByRole('button', { name: 'Share picture' })).toHaveCount(0);
  await window.getByRole('button', { name: 'Copy picture' }).click();
  await toast(page, 'Picture copied');
  const [message, picture] = await noted<[string, Shared['files'][number]]>(page, 'copied');
  expect(message).toBe(wrapped(name));
  expect(picture.type).toBe('image/png');
  isPicture(picture.head);

  const download = page.waitForEvent('download');
  await window.getByRole('link', { name: 'Download PNG' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`medialog-${name}-${YEAR}.png`);
  isPicture([...readFileSync(await file.path())].slice(0, 24));
  await page.keyboard.press('Escape');
  await expect(window).toHaveCount(0);
  await expect(button).toBeFocused();
  if (phone) return;

  // With a share sheet for files, the window has that for the picture.
  await expect(page.getByRole('button', { name: 'Picture' })).toHaveCount(0);
  await listen(page, { files: true });
  await reload(page);
  await button.click();
  await isMain('Copy message');
  await window.getByRole('button', { name: 'Share picture' }).click();
  await expect.poll(async () => (await noted<Shared[]>(page, 'shared'))[0]).toMatchObject({ files: [{ type: 'image/png' }] });

  const friend = await other();
  if (browserName === 'chromium') await friend.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await listen(friend.page, { files: true });
  await visit(friend.page, yearOf(name));
  await friend.page.getByRole('button', { name: 'Copy address' }).first().click();
  await toast(friend.page, 'Address copied');
  expect(await noted(friend.page, 'copied')).toEqual([`http://localhost:${PORT}${yearOf(name)}`]);
  await expect(friend.page.getByRole('dialog')).toHaveCount(0);
});

test('the address of a year has a card, without what isn’t public', async ({ me, playwright }) => {
  const { page, name, phone } = me;
  await log(me, FILM);
  await editor(page).getByRole('button', { name: /Public/ }).click();
  await page.getByRole('menuitemradio', { name: /Private/ }).click();
  await expect(editor(page).getByRole('button', { name: /^Private/ })).toBeVisible();
  await review(page, { stars: 5 });
  await closeLogWindow(page);
  const visitor = await playwright.request.newContext({ baseURL: `http://localhost:${PORT}` });
  const card = async () => /<meta property="og:image" content="([^"]+)"/.exec(await (await visitor.get(yearOf(name))).text())?.[1]?.replaceAll('&amp;', '&');
  expect(await card()).toBeUndefined();
  await visit(page, yearOf(name));
  await page.getByRole('button', { name: 'Share' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Nothing to share yet' })).toContainText('Nothing in your');
  await expect(page.getByRole('button', { name: 'Picture' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await visit(page, '/dashboard');
  await log(me, FILM_2, 'harbour');
  await review(page, { stars: 3 });
  await closeLogWindow(page);
  const address = await card();
  expect(address).toMatch(new RegExp(`^http://localhost:${PORT}/api/year/${name}/${YEAR}/card\\.png\\?v=`));
  const answer = await visitor.get(address!);
  expect([answer.status(), answer.headers()['content-type']]).toEqual([200, 'image/png']);
  isPicture([...await answer.body()].slice(0, 24), [1200, 630]);
  await visit(page, yearOf(name));
  await page.getByRole('button', { name: phone ? 'Picture' : 'Share' }).first().click();
  await expect(page.getByRole('dialog', { name: `Share your ${YEAR}` })).toContainText('Some of your year isn’t public.');
  await visitor.dispose();
});

test('a picture that can’t be made says so, and can be asked for again', async ({ me }) => {
  const { page, name, phone } = me;
  await finish(me, 4);
  let fails = true;
  await page.route(/picture\.png/, route => (fails ? route.fulfill({ status: 200, contentType: 'text/plain', body: '' }) : route.continue()));
  await listen(page, { files: false });
  await visit(page, yearOf(name));
  await page.getByRole('button', { name: phone ? 'Picture' : 'Share' }).first().click();
  const window = page.getByRole('dialog', { name: `Share your ${YEAR}` });
  await expect(window.getByText('No picture')).toBeVisible({ timeout: 15_000 });
  await expect(window.getByRole('button', { name: 'Copy picture' })).toBeDisabled();
  await expect(window.getByRole('button', { name: 'Copy message' })).toBeEnabled();
  fails = false;
  await window.getByRole('button', { name: 'Try again' }).click();
  await expect(window.getByRole('img')).toBeVisible();
});

// ---- Other apps: the contract in the README.

const server = async (port: number, answer: http.RequestListener) => {
  const it = http.createServer(answer);
  await new Promise<void>(done => it.listen(port, done));
  return it;
};

/** Connects the account in `page` to the app, through the page that asks for it. */
const connect = async (page: Page, request: APIRequestContext) => {
  const verifier = crypto.randomBytes(40).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  await page.route(`${oauthClient.redirect}*`, route => route.fulfill({ body: 'back at the app' }));
  await visit(page, `/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: oauthClient.id, redirect_uri: oauthClient.redirect, state: 'abc', code_challenge: challenge, code_challenge_method: 'S256' })}`);
  await page.getByRole('button', { name: 'Allow' }).click();
  await page.waitForURL(/callback\?code=/);
  const back = new URL(page.url()).searchParams;
  expect(back.get('state')).toBe('abc');
  const answer = await request.post('/api/oauth/token', {
    form: { grant_type: 'authorization_code', code: back.get('code')!, redirect_uri: oauthClient.redirect, code_verifier: verifier, client_id: oauthClient.id, client_secret: oauthClient.secret },
  });
  expect(answer.ok()).toBe(true);
  return (await answer.json()).access_token as string;
};

test.describe('other apps', () => {
  // One app at one address: the browsers take turns.
  test.describe.configure({ mode: 'serial' });

  test('connect, the API, the embedded editor on another site, and disconnect', async ({ me: { page, name, phone }, playwright, browserName }, info) => {
    const offset = info.parallelIndex * 10;
    const request = await playwright.request.newContext({ baseURL: `http://localhost:${PORT}` });
    const token = await connect(page, request);
    const headers = { authorization: `Bearer ${token}` };
    expect(await (await request.get('/api/v1/me', { headers })).json()).toMatchObject({ username: name });
    const saved = await (await request.post('/api/v1/entry', { headers, data: { type: 'tv', tmdbId: 9001, season: 1, status: 'watching', progress: 2 } })).json();
    expect(saved.entry).toMatchObject({ title: SEASON, status: 'watching', progress: 2, rating: null });

    // As on the live site: a proxy adds "no frames" to everything.
    const proxy = await server(PROXY_PORT - 100 - offset, (incoming, outgoing) => {
      const onward = http.request({ port: PORT, path: incoming.url, method: incoming.method, headers: incoming.headers }, answer => {
        outgoing.writeHead(answer.statusCode!, { ...answer.headers, 'x-frame-options': 'SAMEORIGIN' });
        answer.pipe(outgoing);
      });
      incoming.pipe(onward);
    });
    const site = `http://localhost:${PROXY_PORT - 100 - offset}`;
    const { url } = await (await request.post(`${site}/api/v1/embed`, { headers, data: { type: 'tv', tmdbId: 9001, season: 1 } })).json();
    expect(url).toContain(`${site}/embed/user-entry?ticket=`);
    const host = await server(PROXY_PORT - 101 - offset, (_, answer) => {
      answer.setHeader('content-type', 'text/html');
      answer.end(`<body style="margin:0"><iframe src="${url}" style="width:100%;height:100vh;border:0"></iframe>
        <script>got = []; addEventListener('message', e => e.data?.source === 'medialog' && got.push(e.data))</script></body>`);
    });
    await visit(page, `http://127.0.0.1:${PROXY_PORT - 101 - offset}/`);
    const got = () => page.evaluate(() => (globalThis as unknown as { got: { type: string }[] }).got);
    const frame = page.frameLocator('iframe');
    await frame.getByRole('button', { name: '+1 episode' }).click();
    await expect.poll(got).toContainEqual({ source: 'medialog', type: 'updated', entry: { status: 'completed', progress: 3, rating: null, notes: '' } });
    await frame.getByRole('tab', { name: 'Review' }).click();
    await frame.locator('[data-rating="80"]').click();
    await frame.getByLabel('Notes').fill('From another site');
    await frame.getByRole('button', { name: 'Save' }).click();
    await expect.poll(got).toContainEqual({ source: 'medialog', type: 'updated', entry: { status: 'completed', progress: 3, rating: 80, notes: 'From another site' } });
    await expect(frame.getByRole('button', { name: 'Watch again' })).toHaveCount(0);
    await frame.getByRole('button', { name: 'Close' }).click();
    await expect.poll(got).toContainEqual({ source: 'medialog', type: 'close' });
    await frame.getByRole('button', { name: 'Remove', exact: true }).click();
    await frame.getByRole('dialog', { name: /^Remove/ }).getByRole('button', { name: 'Remove' }).click();
    await expect.poll(got).toContainEqual({ source: 'medialog', type: 'removed' });
    expect(await (await request.get('/api/v1/entry?type=tv&tmdbId=9001&season=1', { headers })).json()).toEqual({ entry: null });
    host.close();
    proxy.close();

    // Any other page stays out of frames.
    expect((await request.get('/dashboard')).headers()['content-security-policy']).toBe("frame-ancestors 'self'");

    await visit(page, '/dashboard');
    if (phone) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Settings' }).click();
    } else {
      await page.getByRole('button', { name }).click();
      await page.getByRole('menuitem', { name: 'Settings' }).click();
    }
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await settings.getByRole('tab', { name: 'Devices and apps' }).click();
    await expect(settings.getByText('Lilin')).toBeVisible();
    await settings.getByRole('button', { name: /Disconnect/ }).click();
    const sure = page.getByRole('dialog', { name: /Disconnect/ }).getByRole('button', { name: /Disconnect/ });
    if (await sure.isVisible().catch(() => false)) await sure.click();
    await expect.poll(async () => (await request.get('/api/v1/me', { headers })).status()).toBe(401);
    await request.dispose();
    expect(browserName).toBeTruthy();
  });
});
