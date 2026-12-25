# Medialog's design

Medialog looks as if the team behind Skiff (the discontinued mail, calendar, pages and drive suite) had made it, and is
still recognisably Medialog. Quiet, layered, dense where you read and generous where you look. **Posters are the most
colourful thing on every page**; everything around them is a tone of one neutral, with coral for the one thing to do.

This file is the reference for anyone who builds a screen. The values live in code: `tools/themes/roles.ts` (colour),
`styles/globals.css` (type, shape, motion) and `components/ui` (components).

## 1. What comes from where

| From Skiff | From Medialog | Different from both, on purpose |
|---|---|---|
| Control heights 33 / 35 / 42, radii 12 / 14 / 16, weights 380 / 470 / 560, tight headings | Posters, the coral, the logo | A visible focus ring everywhere (Skiff has none) |
| Four surfaces, translucent lines and overlays, soft shadows | Sidebar, top bar, content; every route | Text at 4.5:1 or more (Skiff's grey goes down to 2.2:1) |
| 240px sidebar, 32px rows, one raised row for the main action | Coloured type labels on posters | A darkening scrim instead of Skiff's white one, which posters bleed through |
| Filled, borderless fields that deepen on focus | 22 themes that tint the neutrals | Skeleton posters and rows while loading (Skiff shows a logo) |
| Menus, tooltips and toasts that are always dark | Stars and the rating slider | 40px controls and 44px rows for fingers |
| One-line lists with a mono date | The floating dark navigation on the landing page | Months as headings in the diary |
| A hero in the product's own colour | | |

## 2. Colour roles

Components never name a colour, only a role. Tailwind's own palette is removed, so `bg-white`, `text-base-500` or
`bg-blue-200` produce nothing. Every role is a Tailwind colour: `bg-surface-1`, `text-fg-secondary`, `border-line`.

### Neutrals: one set per theme and mode

| Role | Neutral, light | Neutral, dark | Use |
|---|---|---|---|
| `surface-0` | `#f5f5f5` | `#141414` | Sidebar, sign-in and landing pages |
| `surface-1` | `#fafafa` | `#1a1a1a` | Content |
| `surface-2` | `#ffffff` | `#1f1f1f` | Cards, panels, settings and the entry window |
| `surface-3` | `#ffffff` | `#242424` | Raised things: the main sidebar row, secondary buttons, dialogs, menus |
| `surface-raised` | `#ffffff` | `#383838` | What stands out on `surface-3` or a track: the tab slider, the selected status |
| `fg` | `#0a0a0a` | `#f5f5f5` | Titles, body, values |
| `fg-secondary` | `#545454` | `#b6b6b6` | Labels, descriptions, unselected rows, icons at rest |
| `fg-tertiary` | `#696969` | `#999999` | Details: years, dates, counts, placeholders, section labels |
| `fg-disabled` | `#a7a7a7` | `#595959` | Disabled controls and ornament. Never text people need |
| `line-faint`, `line`, `line-strong` | 5, 9, 14% | 5.5, 9, 16% | Between rows; around cards and secondary buttons; dashed "add" areas |
| `line-control` | `#858585` | `#7b7b7b` | The outline that makes a checkbox, radio or slider visible (3:1) |
| `overlay`, `-strong`, `-heavy` | 4.5, 8, 12% | 6, 9, 14% | Hover and field; selected and focused field; pressed |
| `scrim` | 36% | black 62% | Behind dialogs and sheets |

**How a theme feeds them.** In light mode `surface-0` and `surface-1` are the palette's 100 and 50 steps, white stays
white, and text, lines, overlays and shadows are made of its 950 step. In dark mode the surfaces have the lightness of
Skiff's and take the hue of the palette's 900 step with little chroma (at most 0.03 in OKLCH), so the theme is
recognisable and posters don't sit in coloured light. `fg-secondary` and `fg-tertiary` aren't a fixed opacity: the
generator picks the faintest tone that still reads at 5.8:1 and 4.55:1 on the worst surface it is used on, hovered or
selected. That is what makes 22 themes safe in two modes. Text is solid because lucide's icons overlap their own
strokes, which shows in a translucent colour.

### Colours with a meaning: the same in every theme

| Role | Use |
|---|---|
| `action`, `action-hover`, `action-active`, `on-action` | The coral button: 47, 43 and 38% lightness, white label (4.77:1 and up) |
| `accent` | Medialog's coral, `hsl(11 72% 57%)`. **Shapes and display text only**: stars, progress, slider, a check mark |
| `accent-fg` | Coral for text, links and icons (4.5:1) |
| `accent-tint`, `accent-track` | Behind a coral icon; the empty part of a progress bar |
| `focus` | The focus ring |
| `danger`, `warning`, `success` | Something is wrong, needs attention, went well |
| `type-movie`, `type-book`, `type-series` | Blue, amber, green, away from posters: filter icons, details |
| `status-planning`, `-watching`, `-paused`, `-dnf`, `-completed` | The five statuses |
| `genre-1` … `genre-8` | Genres in the profile |

From `danger` down, the name itself is for text and icons, `-tint` for the background behind it, `-solid` for a shape.

### On a poster or backdrop: the same in both modes

`on-poster`, `on-poster-secondary`, `poster-shade` (the gradient under a title), `poster-line` (a hairline inside the
edge), `poster-chip` (a corner control), and `poster-movie`, `poster-book`, `poster-series` with `-fg` for the type
label. A picture doesn't change with the mode, so neither do these.

### Modes

`<html>` carries `theme-<name>` and `data-mode="light | dark | system"`. CSS alone picks the values, so there is no
script and no flash. Any element may carry its own `data-mode`: **menus, tooltips, toasts and the landing page's
navigation have `data-mode="dark"`** and use the same roles. A `dark:` variant follows `data-mode`, but a component that
needs it is missing a role.

## 3. Type

Geist: `font-normal` is 380, for text; `font-medium` 470, for what you click or scan; `font-semibold` 560, for headings
that need weight. Never bolder. Geist Mono (`font-mono`) for dates, counts in tables, keycaps and section labels.

| Class | Size / line | Tracking | Use |
|---|---|---|---|
| `text-display` | 40–64 / 1.0 | -0.04em | Landing page only, weight 380 |
| `text-h1` | 34 / 40 | -0.03em | Entry title in its window, 404 |
| `text-h2` | 28 / 34 | -0.03em | Landing sections |
| `text-h3` | 22 / 28 | -0.02em | Editor title, sign-in |
| `text-h4` | 19 / 25 | -0.02em | Section titles (`StyleHeader`), dialog titles |
| `text-lead` | 17 / 25 | -0.01em | Overview of an entry, large buttons |
| `text-body` | 15 / 21 | 0 | The default: rows, menus, fields, buttons |
| `text-small` | 13 / 18 | 0 | Details, small buttons, descriptions |
| `text-caption` | 12 / 16 | 0 | Tags, tooltips, keycaps |

A section label (`SectionLabel`) is `text-caption`, mono, uppercase, tertiary. Sentence case everywhere else. Dates are
written "Oct 9, 2025". Numbers that change use `tabular-nums`.

## 4. Shape, depth, space, motion

- **Radius:** `rounded-tag` 4; `rounded-row` 6 for rows and menu items; `rounded-poster` 8 for posters, tooltips and icon
  buttons; `rounded-field` 10; `rounded-control` 12 for buttons; `rounded-card` 12 for cards, dialogs, menus and toasts;
  `rounded-sheet` 16 for phone sheets and large windows; `rounded-full` for chips and avatars.
- **Shadow:** `shadow-1` (raised row, coral button), `shadow-2` (menus, a hovered poster), `shadow-3` (dialogs, toasts).
  Tinted with the theme. In the dark, raised things also get a hairline of light, since a shadow barely shows.
- **Space:** 2, 4, 6, 8, 12, 16, 20, 24, 32, 48. Rows sit 2 apart, controls 8, sections 32. Page padding is 24, on phones
  16. Cards and dialogs have 20 inside, on phones 16.
- **Motion:** hover colours are instant. Dialogs and menus fade in from 96% in 200ms and leave in 120ms, with
  `cubic-bezier(.16, 1, .3, 1)`; sheets slide in 300ms; the tab slider moves in 250ms; a poster lifts 2px in 200ms. With
  reduced motion everything appears at once and loading shapes stand still.
- **Layers:** top bar 20, phone navigation 30, dialogs, sheets and menus 50 (later ones on top), toasts above all.

## 5. Components

Every control: **focus** from the keyboard is a 2px `focus` outline, 2px away; **disabled** keeps its shape, turns
`fg-disabled` and ignores the pointer; **on touch** it grows to at least 40px.

| Component | At rest | Hover | Pressed or selected | Other states |
|---|---|---|---|---|
| **Button** `default` | `action`, white label, `shadow-1` | `action-hover` | `action-active` | Loading (`SubmitButton`): a spinner before the label, same width |
| `outline` (secondary) | `surface-3`, `line`, faint shadow | overlay on top | `overlay-strong` on top | |
| `ghost` | transparent, `fg-secondary` | `overlay`, `fg` | `overlay-strong` | |
| `destructive` | `danger-tint`, `danger` label | deeper tint | | Never solid red: it would compete with coral |
| `link` | `accent-fg` | underline | | |
| sizes | `sm` 33, 13px; `default` 35, 15px; `lg` 42, 17px; `icon` 35 square; `icon-sm` 28 square | | | |
| **Input, Textarea, Select trigger** | `overlay` fill, no border, radius 10, placeholder tertiary | `overlay-strong` | focus: `overlay-strong` and the ring | `aria-invalid`: `danger-tint`, message below in `danger` |
| **Checkbox, Radio** | 16px, `line-control` | `overlay` | `action` with a white mark | |
| **Toggle** (chip) | 33px pill, `line`, secondary | `overlay` | `overlay-strong`, `fg`, coral icon | `aria-pressed` |
| **Tabs** | track `overlay`, radius 10, inset 3, labels secondary | label `fg` | `surface-raised` slider with `shadow-1` | Arrow keys move |
| **Slider** | 6px track `overlay-heavy`, coral range, 18px white thumb with an outline | halo | | Arrow, Page, Home and End |
| **Progress** | 4px, `accent-track` and `accent` | | | |
| **Dropdown, Select list** | dark, `surface-3`, `line`, radius 12, inset 4, `shadow-2`; rows 32, radius 6 | `overlay-strong` | check mark at the right | 44px rows on touch |
| **Popover** | `surface-3`, follows the mode, since it holds forms (calendar, lists) | | | |
| **Dialog** | `surface-3`, `line`, radius 12, inset 20, `shadow-3`, `scrim`; title `h4`, description secondary | | | Long content scrolls inside; 16 around it on phones |
| **Sheet, Drawer** | a panel at the right, 384px, 8 around it, radius 16; or from the bottom with a handle | | | Drag to close |
| **Tooltip** | dark, caption 470, 4×8, radius 8, after 400ms | | | Also on focus |
| **Toast** | dark, 360px, radius 12, icon, title `fg`, text secondary | | | Bottom right; above the navigation on phones. Success, danger and loading differ in the icon |
| **Card** | `surface-2`, `line`, radius 12, inset 20, no shadow | | | |
| **Tag** (`Badge`) | 20px, radius 4, caption 470, tint and text of one meaning | | | |
| **Skeleton** | `overlay-strong`, breathes over 2s | | | The size of what it stands for |
| **EmptyState** | ghosts of what would be there, title 470, one secondary line, a secondary button | | | "Nothing matches" and "nothing yet" are different texts |
| **Error** | `danger-tint` panel: icon, title, what to do | | | |

### Medialog's own

- **Poster** (`UserEntryCard`): 2:3, radius 8, `poster-line` inside the edge, `shadow-1`. Hover or focus: lifts 2px,
  `shadow-2`, a shade rises with title, year and stars. Type label top left, corner control top right. The label is
  coloured text on a dark tint of the same hue, readable on a white cover. Planned entries stand back until hovered.
  While the picture loads, the skeleton colour shows. On touch there is no overlay.
- **Poster grid** (`PosterGrid`): columns of 148 and up, at least three, 12 apart (8 on phones), at most 1280 wide.
- **Row** (`Activity`): 56px, poster 28×42, one line: *who did what*, **title**, year; stars; mono date at the right in
  its own column. `line-faint` between rows, `overlay` on hover. On phones two lines, 64px.
- **Section title** (`StyleHeader`): `h4` 560, a count beside it in tertiary, no line under it.
- **Stars:** `accent`, with empty places in `overlay-heavy`, so five places are always there.

### Where to find them

| Need | Use |
|---|---|
| A page under the top bar | `HeaderLayout` with `Header titleComponent="…"`; its `children` are the search and filters. Page padding is yours: `p-4 lg:p-6` |
| A page in the middle (sign-in, authorise, 404) | `components/layouts/centered` |
| Posters | `PosterGrid` around `UserEntryCard`; `PosterSkeletons` inside it while loading |
| Rows of activity | `Activity`, `ActivitySkeletons` |
| A section's title, a small label | `StyleHeader` (`count`, `action`), `SectionLabel` |
| Nothing there, the end, a failure | `EmptyState`, `EndOfList`, `Error` |
| A button that works on something | `SubmitButton isPending` |
| A window: small, a panel, a whole page | `Dialog`, `Sheet`, `IslandDialog` |
| The editor of an entry | `ContainedModifyUserEntry` with an id, or `EditorWindow` around `ModifyUserEntry` |
| Icon and name of a kind of media | `CategoryIcon`, `categoryNames` |
| Icon, name and colour of a status | `statuses`, `getStatusLabel` in `components/status` |
| A link that looks like a button | `<Button asChild><Link …>` |

## 6. The frame

- **Sidebar** (240, `surface-0`, `line-faint` at its right): logo and name; **Log media**, a raised `surface-3` row with
  `shadow-1` and a coral plus; Home, Discover, Community as 32px rows with 16px icons, selected = `overlay-strong` and
  `fg`; the section label *Categories* with three rows, each with its type-coloured icon and a check when it is on, grey
  and without a check when it is off; at the bottom *Send feedback* and the version. It collapses to nothing with the
  button in the top bar, and then can't be reached with Tab.
- **Top bar** (52, `surface-1`, `line-faint` below): collapse, page title; search, sort and filter in the middle; settings
  and profile at the right.
- **Phones:** no sidebar. A 56px bar at the bottom with Home, Discover, Log, Community and Profile. The top bar keeps the
  title and a menu (categories, feedback, settings); search and filters take a line of their own above the posters.
- **Content** is flush on `surface-1`. No panel in a panel.

## 7. Screens

- **Dashboard, discover, watchlist:** filters in the bar, then posters. Loading: skeleton posters. The end of the list is
  one quiet line.
- **Entry window:** up to 1080 wide, radius 16. Backdrop 260 high with the shade, title `h1` on it, the poster
  overlapping its edge; a left column with actions, ratings and facts as label–value rows; a right column with tagline,
  overview and reviews, a line between them.
- **Entry editor:** 720 wide, never taller than the window. Backdrop with poster and title; one toolbar row (visibility,
  add to list, remove); tabs *Status* and *Review*. Status: five 44px rows with a tinted icon, the selected one raised,
  its progress directly under it. Review: stars and slider, notes, date; *Save* in a bar that never scrolls away. The
  same component fills a dialog, a phone sheet and the embedded iframe.
- **Settings:** 880 wide, 240 for the navigation with an account card. Rows: label and description left, control right,
  `line-faint` between. Appearance as three tiles with a small Medialog in each mode, themes as swatches. Applied at once.
- **Profile:** name and numbers in the top bar; sections 32 apart; a right column of 280. The diary as rows under month
  labels.
- **Landing page:** the dark navigation floats; the hero is a coral panel with 36px corners at the bottom, white display
  text, and the dashboard running out of its lower edge; then `surface-0` with cards on `surface-1`.
- **Sign-in, authorise, 404:** a 360px column on `surface-0`, logo, `h3`, one sentence, fields, one full-width button.

## 8. Words

Short, factual, sentence case, no exclamation marks. Buttons are verbs. A dialog that removes something names what is
lost, and its button names the act: "Remove from library?", "Your rating, notes and progress for it are deleted.",
"Remove". An error says what failed and what to do next.
