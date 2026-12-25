# divvy

Bill splitting for a household: roommates sign in, share groups, add
expenses, see exactly who owes whom, settle up. One Cloudflare Worker per
household, behind Cloudflare Access.

The feature set follows established bill splitting apps; the interface is
designed from scratch around clear balances and phones first.

## Non-negotiables

1. **Balances are never confusing.** Every balance reads as a sentence with
   names and a direction: "Ana owes you $42.10", "You owe Ben $8.00",
   "You and Cy are settled up". Every balance can be expanded into the exact
   bills and payments that make it up, with running totals that add up to the
   number shown. Never show an unsigned number or a red/green number without
   words.
2. **Mobile first.** Designed at 390x844 first, then desktop. No horizontal
   scroll at 360px. Tap targets at least 44px. No nested bottom sheets; one
   full-screen form per task with a sticky primary button. Works with the
   on-screen keyboard open (inputs never hidden behind it).
3. **Nothing silently broken.** Every user flow has a Playwright test on both
   a phone and desktop viewport. Every mutation shows success or the server's
   error message. No native alert/confirm/prompt anywhere.
4. **Money is integer cents** end to end (DB, API, domain). Splits allocate
   leftover cents so shares always sum to the total: the first rounding cent
   goes to whoever added the expense if they share it (repeating bills: the
   template's creator), else to the top payer if they share it (lowest member
   id on ties), else by largest remainder with a per-bill seed for ties.
   Dates are local `YYYY-MM-DD` strings, never UTC conversions.

## Stack

- TypeScript everywhere, strict.
- Astro 7 in server mode with `@astrojs/cloudflare` on Cloudflare Workers.
  Pages are Astro; interactive parts are React islands (expense editor,
  balances drill-down). Tailwind for styling.
- The whole app runs inside one SQLite-backed Durable Object, so every
  multi-step write is one synchronous `transactionSync`. Plain SQL migrations
  in `migrations/NNN_name.sql`, bundled and applied in order when the object
  starts, tracked in a `migrations` table.
- Uploaded files (receipts, attachments, Venmo photos) in R2; receipt scanning
  on Workers AI; repeating bill reminders on a Cron Trigger.
- MCP server with `@modelcontextprotocol/sdk` over stateless Streamable HTTP.
- Tests: Vitest in workerd (`@cloudflare/vitest-plugin`) for domain, services
  and API, Playwright for e2e (phone + desktop) against `wrangler dev`.

## Layout (split into real modules; no god files)

```
src/
  domain/        pure logic, no I/O: money.ts (cents, allocation), split.ts
                 (equal/percent/exact/shares per item, tax/tip/discount),
                 balances.ts (per-expense debts, pairwise net, simplify),
                 recurring.ts (due dates), types.ts
  worker.ts      Worker entry and the Divvy Durable Object (fetch, recur)
  files.ts       R2 access
  db/            connection.ts, migrate.ts, one repository module per table
                 group (users.ts, groups.ts, expenses.ts, payments.ts,
                 recurring.ts)
  auth/          access.ts (Cloudflare Access JWT verification), session.ts
                 (resolve request -> user), dev.ts (local dev user)
  services/      use-case layer combining domain + db + auth checks
                 (createExpense, recordPayment, groupBalances, ...)
  pages/         Astro pages; pages/api/** JSON endpoints calling services
  components/    Astro + React components
  mcp/           server.ts and one module per tool family
  receipts/      scan.ts (Workers AI vision model, JSON schema), prompt.ts
  push/          webpush.ts (Web Push encryption and VAPID signing)
migrations/
tests/           vitest (in workerd)
e2e/             playwright
wrangler.jsonc   Worker, Durable Object, R2, AI and cron bindings
flake.nix        devShells.default
```

## Auth (Cloudflare Access)

- Every request except `/healthz` must carry a valid `Cf-Access-Jwt-Assertion`
  JWT: verify signature against `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`
  (cache keys, refetch on unknown `kid`), check `aud` equals the configured
  Access application AUD, `exp`/`nbf`, and `iss`. Use the `email` claim.
  Never trust the plain `Cf-Access-Authenticated-User-Email` header alone.
- Config: `DIVVY_ACCESS_TEAM_DOMAIN`, `DIVVY_ACCESS_AUD`. If they are unset
  the server refuses to start unless `DIVVY_DEV_USER` is set (dev/e2e only;
  then every request is that email, or the `x-divvy-dev-user` header picks
  one of `DIVVY_DEV_USERS` for multi-user tests).
- First request from a new email creates the user (display name editable,
  defaults to the email's local part). Placeholder members whose invite email
  matches are merged into the new user (their shares and payments move over).
- Sign out link: `/cdn-cgi/access/logout`.

## Data model

- users: id, email (unique), name, created.
- groups: id, name, emoji, created_by, created. group_members: group_id,
  member_id. A member is a user or a placeholder.
- members: id, user_id (nullable), name, invite_email (nullable),
  placeholder (bool). Placeholders are people without an account yet; they
  can be invited by email and claimed on first sign-in.
- expenses: id, group_id, title, date, total_cents, tax_cents, tip_cents,
  discount_cents, category (nullable), notes, created_by, created,
  updated, recurring_id and recurring_month (nullable: the repeating bill and
  `YYYY-MM` it handles), receipt_path (nullable).
  expense_items: expense_id, name, quantity, unit_cents, split_type
  (equal|percent|exact|shares), split JSON (member id -> weight/percent/cents).
  expense_payers: expense_id, member_id, cents.
  expense_shares: expense_id, member_id, cents (computed by the domain on
  save; the source of truth for balances).
  expense_seen: expense_id, member_id, delivered_at, opened_at, viewed_at
  (each the first time, null until then). notify_nudges: user_id,
  dismissed_at, dismissed_offer (install|notify), blocked_at.
- payments: id, group_id, from_member, to_member, cents, date, note,
  created_by, created.
- recurring (repeating bills): id, group_id, title, day_of_month (1..28),
  amount_cents (the usual amount), split JSON (member id -> weight),
  payer_member, starts_month (first month that can be due), reminded_month
  (latest due month pushed to the payer), paused, created_by.
  recurring_skips: recurring_id, month, skipped_by, created.
- chores: id, group_id, name, instructions (one step per line), every_days
  (1..28), starts, ends (nullable), rotation JSON (member ids in turn order),
  created_by. chore_swaps: chore_id, turn_start, member_id. chore_away:
  group_id, member_id, from_date, until_date (the day they're back).
  groups.chores turns the feature on (off by default).
- audit: who changed what, when (expense/payment create/update/delete,
  restore, undo), shown in a group activity feed. An expense `update` keeps
  the fields it replaced as JSON (`previous`) so it can be undone.

## Permissions

- You see a group only if you are a member. You see its expenses, payments,
  balances and activity.
- Any member can add expenses and payments in the group. An expense can be
  edited or deleted by whoever added it or anyone who paid it; a payment by
  whoever added it or either person in it (UI hides the actions for others).
- Any member can add placeholders (with an invite email only if nobody was
  invited with it before). Only the group creator can rename/delete the group,
  rename placeholders or set/change their invite email (an invite decides who
  takes over a placeholder's balance), or remove members. A member with a
  nonzero balance can't be removed.

## Screens (mobile first)

- **Navigation**: four destinations, Home, Groups, Activity and Profile, each
  an icon with its label; the current one is marked with an indicator pill
  (`aria-current="page"`), and a page inside one marks it without that.
  Phones (under 600px): a bar along the bottom. One primary action, an
  extended "Add expense" button floating above the bar's right end on every
  destination and a group's page, opens `/expenses/new` (a group's page
  opens that group's form). Pages it floats over leave room below their
  content so it never covers any, and it shrinks to its icon while you
  scroll down. 600 to 1199px: a navigation rail down the
  left with the FAB (icon only) at its top, then the destinations; content
  is a column of about 44rem beside it. 1200px and up: a persistent
  navigation drawer, the extended FAB at its top, the destinations as rows,
  and under Groups every group you're in (emoji and name) for one click
  switching; an expense or payment marks its group there. Home, a group's
  page and Activity widen to 80rem (Home splits into two columns, balances
  left and recent activity right); every other page stays a 44rem column.
  From 600px every column starts at the rail's or drawer's edge rather than
  centring, so the brand and content never shift between pages.
  The FAB's place is kept on pages without it, so the destinations never
  move. The header (brand, and on
  sub-pages the breadcrumb) lines up with the content's edges; on phones
  sub-pages swap it for the back button. Groups, Activity and Profile show
  their name as a headline. Page swaps stay instant, with no transitions.
  Every page starts with a "Skip to content" link, hidden until focused
  (then an inverse pill at the top left of the content), that moves focus
  past the bar and navigation to the page's content (`<main id="main">`).
- **Home**: a "Due" section first when any repeating bill is due in your
  groups (see Repeating), then one sentence summary ("Overall, you're owed $120.40"), then a list of people with a
  nonzero balance across all groups, each a sentence ("Ana owes you $42.10")
  with a chevron into the drill-down. With groups but nobody to list, a prompt
  to add an expense and the group list as on Groups instead. Before any
  group, "Welcome to divvy" and "Create a group" in place of both, and no
  activity. Recent activity,
  each entry a link: to its expense or payment, to Recently deleted once
  that is deleted, and to the group's Repeating or Members tab for those.
  Under the summary, one dismissible card: "Turn on notifications" ("Get
  told when a bill you're on is added.") wherever the browser can push and
  this device has no subscription and hasn't blocked them, a tab included;
  otherwise, in a tab, "Install divvy" where the browser offers its install
  prompt, or on iPhone/iPad (no push before installing) the Share > Add to
  Home Screen steps. "Not now" (or "Got it") quiets the whole card on that
  device for 14 days (`localStorage`, the time it was tapped), then it comes
  back, and tells the server which offer was dismissed and when.
- **Groups**: the list,
  each group with its member count under its name, then where you stand in
  it ("You owe $12.00 in total").
- **Group**: the members in one line with a "More" menu beside it (Group
  settings for the group's creator, Export CSV, and Activity, which opens
  the Activity page filtered to the group), then tabs Expenses / Balances /
  Repeating / Members. Expenses: the group's "Due" section (see
  Repeating), "Settle up" (outlined; the FAB adds
  to this group; while you're the only member, "Add someone" to the Members
  tab instead), then expenses and payments newest first; at 1200px
  and wider the group's balances sit beside the list. Balances tab: each
  member pair as a sentence; "Simplify" toggle explained in one line;
  "Settle up" per row prefilled with the amount (beside the sentence,
  under it on phones). Repeating tab: the
  group's "Due" section, then its repeating bills, listed in full. Members tab: the list, rename, invite and
  remove, and Add someone. Old links keep working: `?tab=activity` goes to
  `/activity?group=<id>`, `?recurring=1` to the Repeating tab and
  `/groups/[id]/members` to the Members tab.
- **Group settings** (`/groups/[id]/settings`, the creator's only): emoji and
  name with "Save group", and "Delete group".
- **Balance drill-down**: for a person (or person within a group), every bill
  and payment that contributes, newest first, each with its signed effect in
  words ("Dinner: you paid $60, Ana's share $20, so Ana owes you $20") and a
  running total that ends at the headline number. Each line opens its
  expense or payment; a group's Simplify line opens that group's Balances.
- **Add/edit expense**: one full-screen form. "Scan receipt" first (when
  scanning is on), a button that fills items from a photo; its note (how
  many items, or that they don't add up to the receipt's total) goes once
  an item's amount, tax, tip or discount is changed. Title, amount or
  items (toggle "Itemize"), date, who paid (one tap = single payer of the full
  total; "Several people paid" reveals amounts with remaining), split among
  (chips, default everyone in the group), split type per item, tax/tip/discount
  (% or $). Live summary of each person's share at the bottom, sticky Save.
  Validation inline: empty fields say so on the field; split and payer
  problems are listed in the summary, and the chips, values or paid amounts
  they are about point at that list. Files attached while adding can be
  removed before saving.
- **Expense detail**: what it is, who paid, each person's share (you first,
  amounts in a column), items or how it was split (left out for a plain
  equal split, which Shares already says), receipt image if any, "Seen"
  (a quiet line for everyone else with an account and a share or payment,
  except whoever added it: notifications off ("notifications off
  (dismissed Dec 3)" once they said "Not now", "notifications blocked" once
  their browser refused), or when the push reached them, when they tapped
  it and when they first viewed it, e.g. "Ben: delivered 6:31 PM, viewed
  9:02 PM"; times from today, older ones by day), edit/delete for whoever
  may edit it. Every member of the group sees it. Under what it means for
  you, Home's card in a compact form, for people arriving from a link.
- **Activity** (`/activity`, a destination, also "See all activity" under
  Home's recent activity): every group's changes, newest first, 50 at a time with an
  "Older" link (`?before=<entry id>`). Filters: one group (`?group=`) and
  "Recently deleted" (`?deleted=1`), the deletes of expenses and payments
  that are still deleted, each with Restore while inside the 7 day window
  for whoever could delete it. An expense edit that is still the latest
  change to its expense shows "Undo this edit" to whoever may edit it, which
  puts the fields back as they were before it (`POST /api/audit/[id]/undo`)
  and logs "undid an edit". Rows link like Home's. On top, "Find an
  expense" searches titles across your groups (`?q=`, also
  `GET /api/expenses/search?q=`). A search shows only its matches, as
  links, with "Clear search"; with Recently deleted on, only the deletes
  that mention it. Searching keeps the group and Recently deleted filters,
  and picking a filter keeps the search. From 600px up,
  "/" or Ctrl+K on any page opens a quick find dialog that matches as you
  type.
- **Payment detail** (`/payments/[id]`): who paid whom, amount, date, note,
  who recorded it and when. Delete for whoever recorded it or is in it;
  read only for everyone else. Payments have no edit: delete and record
  again. Payment rows in a group's Expenses list open it, like expense rows.
- **Settle up / record payment**: from, to, amount (prefilled), date, note.
  Before any group, "Create a group" instead. Recording a payment, here or
  with Venmo's "Yes, record it", shows "Recorded: ..." with Undo, which
  deletes it again (restorable from Recently deleted like any delete).
- **Add expense, any group** (`/expenses/new`): the Add expense FAB,
  the app shortcut and shared photos land here; with one group it goes straight
  to that group's form, otherwise it asks which group.
- **Installed app extras** (manifest): screenshots for Android's richer
  install sheet (regenerate with `DIVVY_STORE_SHOTS=1 npm run e2e --
e2e/store-screenshots.spec.ts`); long-press shortcuts Add expense and
  Settle up; a share target, so a photo shared from another app is kept as a
  receipt (`POST /share`) and opens Add expense, which reads it when scanning
  is on and otherwise just attaches it.
- **Offline** (`/offline`, static): opening any page with no connection shows
  "You're offline", that divvy needs a connection, and Retry, which loads
  the page asked for again. The service worker (`public/sw.js`) precaches
  only this page and its icon at install, and handles page loads only: they
  go to the network, and the offline page answers only when the request gets
  no response at all. Every response (fresh balances, Access redirects,
  errors) reaches the browser untouched; API calls and assets are never
  handled or cached, so nothing is ever served stale.
- **Repeating**: per group, templates with a title, usual amount, split,
  payer and day of month (1 to 28), shown with their next due date. Edit,
  pause, delete ("Save repeating bill" on the form). A repeating bill never
  adds an expense by itself. From its day each month it is due until someone
  handles that month, and due months never expire: the "Due" section (Home,
  and a group's Expenses and Repeating tabs) lists each as "Rent is due ·
  $2,400.00" with "Add it" (primary) and "Skip this month" (outlined).
  "Add it" opens the group's Add expense form prefilled from the template
  (title, amount, split, payer, dated the due day; `?recurring=<id>&month=`);
  saving links the expense to the bill and month, and the usual amount
  becomes what was saved, so bills that vary (electric) fit. Skipping is
  logged in the activity. A handled month's link shows why it can't be added
  again.
- **Chores** (a group tab once any member turns Chores on in Members): each
  chore leads with whose turn it is (avatar, "Ben's turn" or "Your turn",
  until when, or when the first turn starts), then the rotation as small
  avatars in order (the one up now ringed, the next one marked, anyone away
  dimmed), who's next and your next turn; its steps show open; the schedule
  lists turns a year ahead (Everyone or Just my turns). With two or more
  chores an "Up now" card above them lists every chore with whoever holds
  its turn after swaps and time away (always everyone's), each row going to
  its chore. Swap trades a turn with someone's next later turn. Time away
  (shown once there is a chore) skips someone's turns until they're back.
  Home's "Chores" lists every chore leading with whose turn it is and until
  when (yours under way first), then your own next turn when someone else is
  up, each row going to its chore.
- **Profile**: a visible "Profile" headline, then three headed sections.
  Account: who you're signed in as, your name (Save name turns on once it
  changes), your Venmo username (removing it shows a toast whose Undo brings
  it back as saved, photo included, without checking Venmo again) and your
  sign-in emails. This device: Install (when not installed), "Notifications
  on this device" (asks the browser's permission on tap; iPhone/iPad only
  once installed), and per-user switches for which pushes to get, on every
  device: New expenses (also covers repeating bill reminders), Payments,
  Chores, and that people in your groups can see whether your
  notifications are on and when you've seen a bill; the version (package.json, also in GET
  /api/config) with "Check for updates", and when the server runs a newer
  one, "Update to X" reloads the app. Assistant access: the MCP address
  (with Copy) and assistant access tokens.
  Sign out last (in picker mode, Switch person and Sign out).

## Notifications

Web Push from the Worker with no push library: payloads encrypted with
WebCrypto (RFC 8291 aes128gcm), requests signed with a VAPID JWT (jose). The
VAPID key pair is made on first use and kept in the database, so deploys need
no extra secret. Pushes go out after the change is saved, never blocking it;
a 404/410 from the push service deletes that subscription.

- New expense: everyone with a share or a payment on it, except whoever
  added it ("Ana added Groceries", "Your share is $12.40. 🏠 House").
  Expenses added from repeating bills stay quiet.
- Repeating bill due: its payer, once per due month, under New expenses
  ("Rent is due: add it"); tapping opens the prefilled Add it form.
- New payment: the payer and payee, except whoever recorded it ("Ben paid
  you $20.00").
- Chores: whoever's turn starts that day, once per turn (daily cron); on
  the last day of a turn longer than a day, its holder ("Last day: Trash",
  naming who's up tomorrow); and the people in a swap, except whoever made
  it ("Ana swapped Dishes").
- Tapping one opens the expense (or the group for a payment) in an open
  divvy window when there is one.
- Seen: a push about an expense carries its id, and the service worker
  reports it delivered on arrival and opened on tap
  (`POST /api/expenses/[id]/seen`). Opening the expense's page, its
  `GET /api/expenses/[id]` or MCP get_expense records the first view. Each
  is kept per expense and member (`expense_seen`), first time only. A
  member's notifications count as on when a device of theirs gets New
  expenses (`notifications` on group members and in MCP list_members).
  `notificationStatus` beside it says on, off, snoozed (with when and which
  offer was dismissed) or blocked (a browser answered "denied" when divvy
  asked), kept per user in `notify_nudges` (`POST /api/push/nudges`) and
  cleared when a device subscribes. Profile says people in your groups can
  see this.

Design: clean, calm, legible, Material 3 Expressive. System font stack for
body text, Nunito for the big balance sentences and titles (the M3 type
scale), generous spacing, one accent color, amounts always with words.
Every person's name on screen, and the viewer's "you", shows in their
avatar hue (`RichText` or `PersonSpan`), never as plain text: headings,
crumbs and field labels included; only form controls (options, inputs)
and avatar initials are exempt. The every-screen e2e sweep fails on any
plain name.
Light and dark (follow system). Use skeletons while loading, inline errors,
toasts for success. Every error line leads with the error icon, and every
field, select or chip group it is about is marked invalid and points at it
(`aria-describedby`); a form whose submit fails moves focus to its first
marked control and scrolls it into view. What is typed into the expense,
settle up, repeating bill, new group and Add someone forms (never the
files themselves; the expense form keeps the ones it already uploaded) is
kept as a draft for the browser tab (sessionStorage, by form and what it
adds to or edits; "Add it" on a due bill is its own), so a reload, or the
phone dropping the page while the camera is open, puts it back. The
expense form then says "Your unsaved changes are back." with Start over,
which returns it to how it began and removes files it uploaded. A draft is
dropped once saved, on Discard, or when the form is back as it started; the
leave guard still asks only while the form differs from how it started.

## API

JSON under `/api/**`, all requiring auth, all returning `{ error: string }`
with a 4xx on validation/permission errors. Zod for request validation, and
for what the islands read back: each response they use is parsed with its
schema (`src/client/responses.ts`), and one that doesn't fit shows "The
server answered in a way this page doesn't understand. Reload the page."

## MCP

`POST /mcp` serves MCP to a personal access token, acting as its owner.
Tools: list_groups, list_members,
add_placeholder, add_expense (with dry_run preview, itemized or simple),
get_expense (with Seen), list_expenses, delete_expense, restore_expense,
undo_expense_edit (its latest edit), record_payment, balances (per
person and per group, with the drill-down), list_recurring, add_recurring,
list_due_bills, add_due_bill (optional amount override; the user asking for it
is the confirmation), skip_due_bill. Tool
descriptions tell the assistant to preview with dry_run and confirm with the
user before saving.

## Wall display

`GET /display/:groupId` serves a group's chores to a personal access token
(same check and rate limit as `/mcp`), cut down for a small screen: the group
name, today, and per chore who's up now and who's next, each with member id,
name, start and end. Read only; a group the token's owner isn't in is a 404.

## Receipt scanning

A Workers AI vision model (`SCAN_MODEL`) with the photo as a data URL and a
JSON schema response format. Prompt asks for items, tax, tip, discount, total,
date as YYYY-MM-DD, and spreads discounts not tied to an item across items.
The answer is validated and converted to cents; the image goes to R2 and links
to the expense.

## Repeating bills

Called "Repeating" in the UI; code and routes say `recurring`. A person
confirms every bill: nothing posts on its own. A month is due from the
template's day (starting the month it was created) until handled: an
expense saved for it that isn't deleted (deleting it makes the month due
again), or a skip. Paused templates are never due, and resuming starts from
that month. Any member may add or skip; the template's or group's creator
edits and deletes. A daily Cron Trigger only reminds: one push to the
payer per due month (idempotent), never an expense.

## Chores

Turns repeat every `every_days` from `starts` and go round the rotation in
order. Whoever is away when a turn starts is skipped and the order carries
on from the next person. A swap only changes who does that turn. Moving the
start or the turn length drops swaps. Two chores with the same order, the
second starting on the first one's last day, pair up (dishes, then trash).
Any member adds chores; the chore's or group's creator edits or deletes
them; either person or the group's creator swaps; you mark yourself away,
and the group's creator can mark anyone.

## Deploy

- `wrangler.jsonc` holds no identity: the Access team domain and AUD are
  Worker secrets (`.dev.vars.example` lists them, so the Deploy to Cloudflare
  button prompts for them).
- Point-in-time recovery of the Durable Object (30 days) replaces backups.
- `devShells.default`: node 24, playwright browsers from nixpkgs
  (`playwright-driver.browsers`, pin `@playwright/test` to its version).

## Out of scope for v1

Splitwise import, analytics, share links for people without accounts,
multiple currencies, notes.
