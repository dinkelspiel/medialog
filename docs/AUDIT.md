# Medialog: audit and plan

December 2026. What was found in the whole product, what is done about it, and why. Status: **live** (deployed as a
security fix), **built** (on this branch), **open**, or empty for what isn't built. Decisions start with *build*, *decline*
or *later*. `node tools/checks/audit-status.mjs` counts the rows.

## Who uses it, and what for

Counted on the live site on 25 December 2026, without reading anybody's data: 31 accounts, 25 with a library, 956 entries
over 1162 titles (489 films, 405 seasons, 62 books). Every month since March 2023 somebody has logged something, and in most
months it is one or two people: 3 were active in the last 90 days, 5 in the last year. 8 people follow somebody. 426 entries
are planned, 20 are being watched. 147 have a note. There are 3 lists, 1 challenge, and 1 poll that nobody ever voted in.
Only 2 people chose a language, 1 connected an app, and 3 entries are private.

So: Medialog is a good **log** for a few people who come often, and a **community** page where everyone is told that somebody
started something, with nothing to do about it. Two things follow.

- *The log*: what is done most (an episode, a chapter) takes five steps, and what makes a log worth keeping (looking back)
  is missing. Nobody can bring their history along, or take it with them.
- *The social half*: a rating or a review gets no answer, a title has no page to talk about, and there is no reason to open
  the app when you didn't watch anything. What works with thirty people is specific: *this* title, *your* friend, a reply.
  Rankings and "popular" lists need a crowd, and fall flat here.

## What will be different

1. **Continue** at the top of Home: what you are in the middle of, one tap for the next episode, a page number for a book,
   undo, and the next season when one ends.
2. **A page for every title**, open to anyone with the address: what your friends thought and how far they are, reviews, the
   other seasons, cast, where to watch it.
3. **Answers**: likes and comments on what somebody logged, a feed of the people you follow with progress in one row and the
   review in full, and a bell.
4. **Your year**: a page to look back on, and to send to friends in January.
5. **Bring your history, take it with you**: Letterboxd and Goodreads files in, everything out.
6. **Something to watch, through people**: what the people you follow loved, and what is on both your watchlists.
7. **An account that is yours**: log out, change email and password, see devices and connected apps, a picture, delete it.

## Groundwork

| Id | What | Why | Where | Size | Decision | Status |
|---|---|---|---|---|---|---|
| G1 | Activity knows its entry (`UserActivity.userEntryId`) and from where to where progress went. Without a link it is for its owner alone | It only knew the title, so who may see it was guessed, and removing an entry left it behind | schema, visibility.ts | M | build | built |
| G2 | One place that changes a library entry, in one transaction: status, progress, dates, activity, streak | Rules sat in a 200-line mutation and again in the browser; a failed save left a feed row | server/library | L | build | built |
| G3 | The importers rewritten: one lock per title, few statements, nothing half-done, missing countries and languages survive | A film took about 2000 statements; one from Hong Kong or in Cantonese always failed | server/catalog | L | build | built |
| G4 | Unique keys on follows, list places and session tokens, indexes on what is looked up; the upgrade makes the keys first, so `db push` needs no `--accept-data-loss` | Double clicks made doubles; every request read the whole session table | schema, cli upgrade | S | build | built |
| G5 | `pnpm cli upgrade`: ratings of 0 become empty, activity is linked to entries. Repeatable, in plain SQL so that no `updatedAt` moves | The owner runs one command, before and after the new version starts | cli | M | build | built |
| G6 | Days belong to the person: a time zone per account, taken from the browser, for streak, diary and heatmap. A record never goes down | A film logged at 00:30 in Sweden counted for the day before | schema, lib/days.ts | M | build | built |
| G7 | Tests of who sees what, logging, importing, the API; a browser suite in Chrome and Firefox | There were none | tests, e2e | L | build | built |
| G8 | One rule for which time counts of a title watched more than once: the latest by the day it was watched or begun | "Newest" was the highest id, and a history brought in today would beat what you watch now | server/library | S | build | built |

## Security

| Id | What | Why | Where | Size | Decision | Status |
|---|---|---|---|---|---|---|
| S1 | Password hashes and email addresses reached every visitor of a profile; the person who invited you came along whole | 15 hashes in a sample of 4 profiles | profile, safeUserSelect | M | build | live |
| S2 | Email addresses in the feed, profiles and libraries | 36 in the same sample | publicUserSelect | S | build | live |
| S3 | The reset page without an id opened somebody's link, and links never expired | Anyone could take over an account | resetLink.ts | S | build | live |
| S4 | Friends-only and private entries showed in profiles, libraries, the feed, numbers and challenges; an unfollowed person kept access | The setting did almost nothing | visibility.ts | M | build | live |
| S5 | Session tokens from Math.random, in a cookie scripts can read | Guessable; old ones are exchanged on the next visit | session.ts, proxy.ts | M | build | live |
| S6 | No limit on wrong passwords; the address came from what the client sent | Passwords could be tried without end | rateLimit.ts | M | build | live |
| S7 | Imports open to anyone | Anyone could fill the database and use up TMDB | import.ts | S | build | live |
| S8 | Known critical holes in Next.js and React; axios, undici, MariaDB, zod | Code execution on the server | package.json | S | build | live |
| S9 | Production ran as development: stack traces, a delay on every public call | Leaks and slowness | package.json, trpc.ts | S | build | live |
| S10 | `dashboard.get` sent any account other people's private notes | Unused, so removed | dashboard.ts | S | build | live |
| S11 | An app's token worked as a full login, and could approve itself again | An app asked for the library and got the account | validateSession.ts | M | build | live |
| S12 | The embedded editor had a full login that the app could read | It is held to its one entry now | embedSession.ts | M | build | live |
| S13 | Following twice made unfollowing half work | Access stayed | follows route | S | build | live |
| S14 | The way back after signing in could lead to another site | Phishing | safeRedirect.ts | S | build | live |
| S15 | Removing an entry left its activity, which could show a private one | | userEntry.remove | S | build | live |
| S16 | Averages, bars, counts and trending only use what the viewer may see | The brief allows averages to count everything. With one or two ratings a title, an average of 60 beside a visible 80 gives away the hidden 40 | entries.ts, community.ts | S | build | built |
| S17 | Imports and feedback without a limit per person | One account can use up TMDB or flood GitHub | import, github | S | build | built |
| S18 | `.env` and `.git` are copied into the image | Whoever gets the image gets the keys | .dockerignore | S | build | built |

## Fix

| Id | What | Why | Where | Size | Decision | Status |
|---|---|---|---|---|---|---|
| F1 | A saved note or rating comes back as it was, and the next Save writes the old one over it | People lose what they wrote | dashboard, editor caches | M | build | built |
| F2 | "Completed" on something completed moves its date to now and tells everyone again | The diary gets wrong | library | S | build | built |
| F3 | Saving a note on something planned gives it a watched date; every save adds to the heatmap | Reviews that never show, a wrong diary | editor, library | S | build | built |
| F4 | Emptying the progress field saves 0; a title without a length completes at 1; progress past the end and halves break | | editor, library | S | build | built |
| F5 | A failed change of status or visibility stays on screen: "Private" while it is public | | editor | S | build | built |
| F6 | Rating with a note could delete the activity of another title | | userEntry.update | S | build | built |
| F7 | `userEntry.get` opens the oldest time of a rewatched title | The README says the newest counts | userEntry.get | S | build | built |
| F8 | Films get no translations, so they show and are found by their original title only | Every film since July 2025; reads `name` where TMDB says `title` | catalog | S | build | built |
| F9 | Series fail on a missing language, half-imported seasons stay, dates of 1970, details never refresh | 35 seasons "from 1970" | catalog | M | build | built |
| F10 | A book takes title and length from whichever edition has the oldest date | Odd titles, "no editions" | catalog | M | build | built |
| F11 | Search breaks on `&` and `#`, fails when TMDB or Open Library fails, and books push out films | The first step of logging | catalog search | M | build | built |
| F12 | New titles have no slug (326 on the live site), and some share one | The address becomes `/entry/<id>-<title>`; old addresses still lead there | entry page | S | build | built |
| F13 | Lists: nothing goes to the first place, moves do nothing in 1 of 6 cases, a gap after adding, add is also remove | | lists | M | build | built |
| F14 | Lists change on screen only after a reload; a title in your library can't be added from the list; clearing a description does nothing; long ones crash | | list page | M | build | built |
| F15 | Two quick taps log a title twice | It looks like a rewatch | library.add | S | build | built |
| F16 | Streaks: 0 after the first log, one for people who never logged, a record a day short, and a write on every visit to a profile | | days.ts | S | build | built |
| F17 | Back leaves the entry window open, and a title opened from a title leaves the wrong address | | EntryIslandContext | S | build | built |
| F18 | Saving moves the poster to the end of the grid | | dashboard | S | build | built |
| F19 | Languages appear twice, and one of the two gives no translations | | translations, settings | S | build | built |
| F20 | API: a series is imported again on every call past its end. (Progress on a finished title stays as apps know it: the number moves, status and day don't) | | apiV1 | S | build | built |
| F21 | Signed-out Discover is an error after 13 seconds | | discover | S | build | built |
| F22 | The embedded editor is blocked on other sites | `X-Frame-Options`; a `frame-ancestors` of our own takes precedence | next.config | S | build | built |
| F23 | Deleting a poll deletes somebody else's vote; voting shows an error after saving; any title could be voted for | Goes with the polls (R1) | list.ts | S | build | built |
| F24 | Dead links to /blog and /about on the landing page | | guest header | S | build | built |
| F25 | A search hit whose title is gone breaks the Log window | | search | S | build | built |
| F26 | The version in the sidebar always says "dev" | | sidebar, Dockerfile | S | build | built |
| F27 | Filters for categories load after the page: everything is fetched twice and the switches jump | | layout | S | build | built |
| F28 | Activity skipped one row at every page border | | community.ts | S | build | live |
| F29 | Signed-out calls answered 500 after 13 seconds instead of 401 | | trpc.ts | S | build | live |
| F30 | Only the last season of an imported series could be searched | Was fixed on the server, in no repository | import.ts | S | build | live |

## Add

| Id | What | Why for people | Where | Size | Decision | Status |
|---|---|---|---|---|---|---|
| A1 | **Continue** on Home: next episode in one tap, a page or minute in a field, undo, finish and rate, and the next season | Five steps every evening become one; the feed gets the news too | home | M | build | built |
| A2 | **Title page** for everyone, the same as the window: friends' ratings and progress, reviews, other seasons or films of the series, genres, cast and makers, a card when the link is shared | A title could not be opened, shared or talked about. A link in a chat is the one thing that reaches people who don't open the app | entry | L | build | built |
| A3 | **Likes and comments** on what someone logged, for whoever can see it now; seen by signed-in people only | A review gets an answer | feed, title page | M | build | built |
| A4 | **Feed**: people you follow or everyone, progress of a day in one row, reviews with their text | Six rows of "started" say nothing | community | M | build | built |
| A5 | **Bell**: followed, liked, commented. Made when it is read, from what the reader may see now, so it never names something hidden since | A reason to come back without having watched | notifications | M | build | built |
| A6 | **Your year**, for every year with entries, from the entries and not the activity, with the visibility of its viewer | The reward for logging; something to send round in January | year | M | build | built |
| A7 | **Bring your history**: Letterboxd and Goodreads, with a preview, a choice of who sees it, no guesses, no flood in the feed, and one button to undo | Nobody starts again from zero | import | L | build | built |
| A8 | **Take it with you**: everything you logged as CSV and JSON | Trust in a site that one person runs | export | S | build | built |
| A9 | Suggest a title to someone who follows you | Needs a table, and a link in the group chat does the same now that titles have a page | title page | S | later | |
| A10 | **Through friends** in Discover: loved by people you follow, on your watchlist and theirs | Finding something to watch with 30 people works through people, not statistics | discover | M | build | built |
| A11 | **Account**: log out, change email and password, devices, connected apps, delete the account | None of it could be done | settings | M | build | built |
| A12 | **A picture and a line about yourself** | Rows of letters are hard to tell apart | settings, avatar | M | build | built |
| A13 | **Watch it again** as a step of its own; the times you saw it listed in the editor; one poster per title | Rewatching happened by accident or not at all | library, editor | M | build | built |
| A14 | **Tap the stars** to rate, half a star a step; the slider for finer; take a rating away. A rating is only sent when it was touched | A slider is slow on a phone, and 0 stood for "none". Most ratings lie between half stars and must stay so | editor | S | build | built |
| A15 | A review that isn't saved is kept, and closing asks | Lost text is the worst thing a log can do | editor | S | build | built |
| A16 | Where to watch, for your country, fresh from TMDB | Accounts have no country, and every visit would ask TMDB | title page | S | later | |
| A17 | Install it as an app on a phone | Two taps nearer | manifest | S | build | built |
| A18 | A start for new people: bring a history, find people, log the first title | An empty page with one button | home | S | build | built |
| A19 | Password reset link, made by the owner with one command | Nobody could ask for one, and there is no mail server | cli, login page | S | build | built |
| A20 | A new list with a name of its own, from your profile; every list of a person, not the first ten | Lists could only begin from a title, and got names like "x's 2nd list" | lists | S | build | built |
| A21 | Take back an activity | Nothing could be removed from your own profile | feed | S | build | built |
| A22 | People to find: everyone here, in search of a name | Without a link you couldn't find anybody to follow | community | S | build | built |
| A23 | When you started something, next to when you finished | | library | S | build | built |
| A24 | Who sees new entries: a setting | Title pages and comments make a log more visible than it was | settings | S | build | built |
| A25 | An address for one log: the review in full, its likes and comments | The bell and a shared link need somewhere to go | log page | S | build | built |
| A26 | Reviews of something you are in the middle of stay folded | Spoilers | reviews | S | build | built |

## Change

| Id | What | Why | Where | Size | Decision | Status |
|---|---|---|---|---|---|---|
| C1 | Profile: 105 statements to a few, half the page | 146 ms and 392 kB, the slowest page | profile | M | build | built |
| C2 | Pages arrive with their content | Home, Discover, Community and the library came empty and asked again | pages | M | build | built |
| C3 | Libraries and Discover send what a poster needs, and filter in the database | 210 kB for 60 posters | dashboard.ts, entries.ts | M | build | built |
| C4 | Less script: no database client in the browser, editor and log window when they are opened | 1 MB of script on every page | imports | M | build | built |
| C5 | Landing pictures as WebP | 4.5 MB each | public | S | build | built |
| C6 | Image in stages, without root, build tools or secrets, on a supported Node; health check | 3.3 GB, Node 20 is out of support | Dockerfile | M | build | built |
| C7 | GitHub checks types, lint, tests and build; only the main branch becomes `latest` | Every push of any branch became `latest` | workflow | S | build | built |
| C8 | Nightly backup script with rotation, and how to restore | Dumps were made by hand | tools/backup.sh | S | build | built |
| C9 | ESLint without errors | 52 errors hid real ones | everywhere | M | build | built |
| C10 | README: setting up, testing, deploying, going back | Only the API was described | README | S | build | built |

## Remove

| Id | What | Why | Where | Size | Decision | Status |
|---|---|---|---|---|---|---|
| R1 | Polls on lists | 1 poll in all the years, 0 votes, 500 lines and two tables. The tables stay for the owner to drop | list | S | build | built |
| R2 | `migration/`, `client/`, unused components, routes and packages | Dead | | S | build | built |
| R3 | Writing 200 rows of watch providers per film | Never read; 213k rows, out of date the next month. The table stays | catalog | S | build | built |
| R4 | Challenges on lists | 1 in all the years; but it shows the progress of friends side by side, which A4 has not | list | | decline: keep it, fixed and faster | |
| R5 | 22 themes | 7 of 31 people chose one; they cost nothing now that they are generated | themes | | decline | |

## Open issues on GitHub

| Id | What | Decision | Status |
|---|---|---|---|
| #82 | Stars instead of a slider | build: A14 | built |
| #81 | Profile pictures | build: A12, without banners | built |
| #80 | Dark mode | build: done in the redesign | built |
| #79 | Genres on all media | build: A2, on every title | built |
| #75 | The Departed fails to import | build: G3 | built |
| #71 | Notifications | build: A5, without changelogs | built |
| #70 | Sentimental Value has its Norwegian title | build: F8, and `pnpm cli catalog:refresh` for those already here | built |
| #69 | Install on a phone | build: A17 | built |
| #68 | You might like, through others | build: A10 | built |
| #67 | Remove activities | build: A21 | built |
| #66 | Profile stays old after a change | build: with F1 | built |
| #65 | Progress as text in "In progress" | build: with C1 | built |
| #64 | Graph of the time of day | decline: the time is when it was logged, not when it was watched | |
| #62 | Leaving the progress field counts as progress | build: F4 | built |
| #61 | Notes at a page or a minute | later: comments (A3) come first; see whether people write more | |
| #60 | Activity in proportion to progress | build: with A4; an activity says from where to where, and the heatmap counts episodes | built |
| #59 | Ratings of 0 become empty | build: G5 | built |
| #55 | One poster per title | build: A13 | built |
| #54 | Started and completed dates | build: A23 | built |
| #52 | Bypass auth | build: S1 to S15; the report has no details, so the owner should check it against them | live |
| #50 | Centre fewer than six posters | decline: the redesign lines posters up from the left on purpose, and Continue and the start for new people fill the page | |
| #49 | Date picker in Firefox | build: tested in Firefox | built |
| #48 | Games | decline: needs a source with an account (IGDB) and a kind of progress of its own | |
| #17 | Ask before unsaved changes are lost | build: A15 | built |
| #14 | Community page: friends, popular among friends | build: A4, A10 | built |
| #13 | Import from other services | build: A7: Letterboxd and Goodreads. IMDb and StoryGraph can follow the same way | built |
| #12 | Top rated pages | decline: Discover sorts by rating; a top 250 of 1162 titles with one or two ratings each says little | |
| #11 | Suggest titles on sign-up | build: A18 | built |
| #7 | Profile: description, background, picture | build: A12: picture and description | built |
| #5 | Lists: one a day, who may vote | decline: polls go (R1), and one challenge in three years asks for no second kind | |

## Upgrade of the live site

The exact commands are in the README. In short: back up; build the new image while the old one runs; from the new image,
`cli upgrade:before` (makes the unique keys under the names Prisma gives them), `prisma db push` (then only adds tables,
columns and indexes), `cli upgrade`; start the new version; `cli upgrade` once more for what the old one wrote meanwhile;
`cli catalog:refresh` for titles without translations. Rehearsed on MySQL 8.4 with a fresh copy.

The old version keeps working against the new schema: every new column is nullable or has a default, no enum gets a new
value, and activity is still written the way the old version reads it. So going back is starting the old image again.

New columns: `UserActivity.userEntryId`, `progressFrom`, `progressTo`; `UserEntry.startedAt`, `importId`; `User.bio`,
`timeZone`, `notificationsSeenAt`. New tables: `UserEntryLike`, `UserEntryComment`, `UserAvatar`, `Import`. No column or
table goes. For the owner to drop one day: `UserListPoll`, `UserListPollVote`, `EntryWatchProvider`, `WatchProvider`.

## What the critic of this plan changed

A reviewer attacked the first version. Taken over: the order of the upgrade, activity without a link is private, ratings are
only sent when touched, plain SQL for data changes, API v1 takes and returns empty ratings, the embedded editor names its
entry by an explicit list, no new enum values, the bell is read and not stored, rules for comments, averages from what one
may see, one rule for the time that counts, undo and visibility for imports, pictures without location and with a hash in
their address, days by the calendar, addresses by id, unique keys only where nothing reorders, no index for search engines
on pages about people, default visibility, an address for a review, folded spoilers. Not taken over: a unique key on titles
(one process and a lock are enough, and the live site has no doubles), and leaving the image, the checks and the backup for
another time (they are small, and the old image stays one command away).

## What the review of the finished branch found

A reviewer read the diff and tried it. Everything it found is fixed, and has a test unless it says otherwise. Testing 3 again showed that a new account with a category off still missed the welcome; that is fixed too.

| | Finding | |
|---|---|---|
| 1 | A link in a title's window changed the page behind it, and the window stayed | fixed |
| 2 | The first line of the deploy steps ran a script that the pull after it brings | fixed: pull, then back up |
| 3 | Continue and the welcome were gone for anyone with a category switched off | fixed |
| 4 | A review written later than the day something was finished was no news | fixed |
| 5 | An app that syncs progress took the date from something finished | fixed: for API v1 it stays as it was |
| 6 | After a reload with the window open, the title's page didn't show what was changed | fixed |
| 7 | An import without a date came before the book being read | fixed |
| 8 | Undo took back the status and left the rating and the note | fixed: it is only offered when nothing was written or rated |
| 9 | The compose file couldn't open a database made by the one before it | fixed: the versions it had; tried by the reviewer |
| 10 | Text typed while a review was being saved was lost | fixed |
| 11 | The next person to sign in in a tab could see what the last one had loaded | fixed |
| 12 | The feed began again when the last row of a page was gone | fixed |
| 13 | An app couldn't finish a title that stood at its end already | fixed |
| 14 | Undoing an import missed plans that were made while it ran | fixed |
| 15 | Undoing an import left a filled plan with another visibility and date | fixed |
| 16 | Changing the password leaves connected apps in, and didn't say so | fixed: it says so, and where to disconnect them |
| 17 | Discover and a title's page averaged differently after a rewatch | fixed |
| 18 | Going back worked for one deployment only | fixed: a tag with the day |
| 19 | The new image has no `.env` in it, so `db push` needs its address from the service | fixed: a step that lists what is there. The live service has all of them |

Found while looking at the pictures: the date picker was black on dark in dark mode, on the live site too. Fixed. On a phone the editor's sheet could slip
upwards for good when something in it was focused while it slid in; it can't any more, and there is a test. The page where
an app asks for access said the app could only be disconnected in the app; Settings does it too, and it says so.

## Speed, before and after

`tools/checks/timing.mjs` against production builds of the live version (7e6a209d) and of this branch, one after the other
on one machine and one database: the median of ten runs after three to warm up, and of three such rounds. *Content visible*
is what somebody waits for: from opening the address until the posters or rows are on the screen, in Chrome. On the live site
the old pages also waited for a second trip to the server.

| | Baseline | New | | Reason |
|---|---|---|---|---|
| server: /, 58 → 53 kB | 25 ms | 19 ms | -24% |  |
| server: dashboard, 36 → 279 kB | 16 ms | 47 ms | +194% | was an empty shell; now it brings its posters, which took a second request of 40 to 50 ms before |
| server: discover, 36 → 318 kB | 15 ms | 42 ms | +179% | the same: its posters and what friends loved come with it |
| server: community, 36 → 189 kB | 15 ms | 40 ms | +174% | the same: the feed comes with it |
| server: profile, 376 → 277 kB | 146 ms | 71 ms | -52% |  |
| server: library, 34 → 254 kB | 18 ms | 39 ms | +114% | the same: the posters come with it |
| server: list, 94 → 86 kB | 32 ms | 26 ms | -20% |  |
| server: profile, signed out, 361 → 232 kB | 130 ms | 58 ms | -55% |  |
| query: library, 210 → 26 kB | 35 ms | 24 ms | -32% |  |
| query: library, search, 184 → 25 kB | 50 ms | 45 ms | -10% |  |
| query: discover A–Z, 77 → 18 kB | 21 ms | 23 ms | +11% | 2 ms: averages leave out what the reader may not see, and older viewings |
| query: discover by rating, 120 → 20 kB | 28 ms | 26 ms | -5% |  |
| query: search, 13 → 3 kB | 14 ms | 12 ms | -21% |  |
| query: entry, 7 → 8 kB | 14 ms | 11 ms | -20% |  |
| query: feed, 63 → 30 kB | 20 ms | 23 ms | +13% | 3 ms: ratings, notes, likes and comments of each row, and who may see it |
| query: trending, 0 → 0 kB | 6 ms | 9 ms | +40% | 3 ms: the same, over an empty month in this copy |
| query: activity, 14 → 12 kB | 13 ms | 14 ms | +11% | 1 ms: the same as the feed |
| browser: dashboard, content visible | 242 ms | 141 ms | -42% |  |
| weight: dashboard, first visit | 1641 kB | 1532 kB | -7% |  |
| browser: discover, content visible | 195 ms | 144 ms | -26% |  |
| weight: discover, first visit | 1536 kB | 1563 kB | +2% |  |
| browser: community, content visible | 148 ms | 122 ms | -18% |  |
| weight: community, first visit | 504 kB | 549 kB | +9% |  |
| browser: profile, content visible | 208 ms | 156 ms | -25% |  |
| weight: profile, first visit | 700 kB | 660 kB | -6% |  |
| browser: library, content visible | 246 ms | 139 ms | -43% |  |
| weight: library, first visit | 1675 kB | 1555 kB | -7% |  |
| browser: list, content visible | 111 ms | 106 ms | -5% |  |
| weight: list, first visit | 625 kB | 595 kB | -5% |  |

## Later

- A9 and A16, with the reasons above. IMDb and StoryGraph files.
- Pinned favourites on a profile.
- New episodes of series in progress checked by themselves.
- Pages for people (actors, writers).
