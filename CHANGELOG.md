# divvy

## 0.10.1

### Patch Changes

- 4d97bbd: The MCP `balances` tool now returns a group's debts as `debts`, following the group's Simplify setting, and each member's group-wide net as `memberTotals`, so agents no longer read the simplified plan or a member's group total as what that person owes you.

## 0.10.0

### Minor Changes

- 5711f2b: Add a read-only chores endpoint for wall displays, signed in with a personal access token

## 0.9.0

### Minor Changes

- 8eabefa: The notifications card now shows in browser tabs and on expense pages, comes back 14 days after Not now, and others can see who snoozed or blocked notifications.

## 0.8.0

### Minor Changes

- f8c0b24: An expense shows, for everyone else on it, whether their notifications are on and when the push reached them, when they tapped it and when they first viewed it.

## 0.7.0

### Minor Changes

- ba1d510: Chores push a reminder on the last day of your turn, naming who's up next.

### Patch Changes

- 2127e84: Names on Home's chores, repeating bills, the itemized expense form, attachments and a person's page now show in their color like everywhere else.

## 0.6.1

### Patch Changes

- a5a3ac8: Home's chores lead with whose turn it is, for every chore, not only yours.

## 0.6.0

### Minor Changes

- f198cf4: Chores show who's responsible at a glance: an "Up now" roster lists every chore with whoever holds its turn, each chore card leads with that person's avatar and "Ben's turn" above a rotation strip (now ringed, next marked, away dimmed), and Home says who's on a chore until your turn comes.

### Patch Changes

- 7e30537: From 600px every page starts beside the navigation instead of centring, so the divvy brand and content stay put between pages, and Add expense stays on Profile too.

## 0.5.1

### Patch Changes

- 1406bf4: Activity search shows only its matches with a Clear search button, keeps the group and Recently deleted filters, and picking a filter keeps the search.
- da4be6f: Add chore and Add repeating bill no longer stretch across wide screens.
- 9148c51: Profile shows Assistant access as its own section, with the MCP address on its own line and a Copy button.
- 7145fe0: Back from an expense or payment opened in Activity, or from a page opened from a payment, returns there instead of to the group.
- f540612: On phones a group's Balances rows put Settle up under the sentence, so the sentence gets the whole row.
- 22757c1: Unselected filter chips draw their edge in the outline color, so it keeps 3:1 contrast in light and dark mode.
- a0e0c23: The chore form's Save bar sits beside the navigation rail and lines up with the form on wide screens, like the other forms.
- 09b3451: Chores: the Chores setting is a switch like Simplify, the forms say "Save chore" and "Save time away", What to do and Schedule show a chevron that turns when open, Add chore and Edit get their icons, and a bad "Back on" date is marked on the field.
- ac4a95d: Inline confirms (Delete, Remove, Revoke) move focus to Cancel, close on Escape and hand focus back to their button.
- 9d0412d: Dark mode surfaces use the baseline Material 3 tones (page tone 6, cards tone 10), a little lighter than before, so cards stand apart from the page.
- a71645e: An expense split equally no longer repeats its people in a Split card under Shares.
- b2cf5b4: The Save bar under the expense, settle up, repeating bill and chore forms lines up with the form on wide screens.
- fb9fd99: Files attached while adding an expense come back with its draft after a reload, and Start over removes them.
- 4456f1d: Every line in a person's drill down opens: payments open their payment page, and a Simplify line opens the group's balances.
- f8f8004: When the expense form puts back unsaved changes it says so, with Start over to go back to how the form began.
- f8f8004: In the expense form, share amounts in the summary stay on one line next to long names, and a file attached by mistake can be removed before saving.
- d2c9613: On an expense, Who paid and Shares show each amount in a column with you listed first, and someone who cannot add files sees "No attachments." instead of "No attachments yet."
- 03ed4bc: The groups list shows each group's member count on its own line under the name.
- dee9019: A group's tabs no longer run into each other on narrow phones; when they don't all fit, the strip scrolls and keeps the current tab in view.
- 71a0e82: Form labels wrap instead of cutting off, so a long name keeps the "paid" or "(shares)" after it.
- 9b2215d: Long page titles on phones wrap to a second line instead of being cut off.
- e334479: On phones a placeholder's More button sits beside the name like everyone else's, with Rename and Invite below, and long invite emails wrap.
- 3854e05: Before your first group, Home welcomes you instead of saying you're all settled up and hides the empty activity, and Settle up offers Create a group instead of a dead end.
- 8bc9a33: The offline page's Retry button is a full 48px tap target, and a disabled notification switch no longer shows a pointer.
- 3bcb008: Recording a payment, from Settle up or Venmo's "Yes, record it", now offers Undo in its toast, which deletes the payment again.
- 3c14662: Repeating bills are one card each instead of boxes inside a card, so Edit, Pause and Delete fit on one line on narrow phones.
- 9148c51: Save name turns on only once your name changes, and a blank name says why.
- fb9fd99: The receipt scan note goes away once an item amount, tax, tip or discount is changed, so it never describes amounts that are no longer there.
- 76f919c: On wide screens Settle up's Record payment bar lines up with the form above it.
- e785827: Sharing to divvy without a photo explains what happened and that you can still add the expense by hand.
- 1d24f6c: A group with only you in it offers "Add someone" instead of Settle up.
- b6b50a4: A failed save takes down the previous "Saved" toast, and removing a Venmo username that fails now shows why.
- 549529f: Time away shows on the Chores tab once the group has a chore.
- 91f806e: The Venmo check card asks "Is this you?" only for a username Venmo found; otherwise it says "Not found on Venmo" or "Couldn't check Venmo" and offers Edit.
- 5bc91b0: Removing your Venmo username shows a toast with Undo, which brings it back with its photo without checking Venmo again.

## 0.5.0

### Minor Changes

- d2d2492: A new Activity page lists every group's changes, newest first, with older pages, a group filter and a Recently deleted filter whose Restore brings an expense or payment back within 7 days. Home's recent activity links to it.
- 0e8fca8: Home and Groups lead with an Add expense button that opens the group picker
  (or the form, with one group), and Scan receipt now sits at the top of the
  expense form.
- b3a4cb7: Find an expense by title across your groups from the Activity page, and on a keyboard press / or Ctrl+K there for a quick find that matches as you type.
- 5b12433: The Groups list shows where you stand in each group ("You owe $12.00 in
  total") and how many members it has. Home with nothing owed prompts you to
  add an expense and lists your groups instead of showing nothing.
- 0ac38bc: A group's tabs are now Expenses, Balances, Recurring and Members. Recurring bills get their own tab, listed in full. A More menu beside the members holds Group settings (a page of its own for the creator, with emoji, name and delete), Export CSV and the group's Activity, which opens the Activity page filtered to the group. Expenses leads with Add expense and Settle up on one row, and on wide screens shows the group's balances beside the list. Old links to the Activity tab, the recurring section and the members page still land in the right place.
- 57b8d55: Wider screens get real navigation: from 600px a rail down the left with Add expense at its top, and from 1200px a drawer that also lists every group you're in for one click switching. Content sits beside it, lined up with the header, and on wide screens Home shows balances and recent activity side by side.
- 227fcef: Activity entries open the expense or payment they are about, and payments have their own page (who paid whom, the note, who recorded it, Delete for those allowed) that the group's Expenses list links to like an expense.
- f838f94: The phone bar has four destinations, with Activity next to Home, Groups and Profile, and an Add expense button floats above it on Home, Groups, Activity and a group's page (where it adds to that group). Groups and Activity show their name as a headline, and on a keyboard / or Ctrl+K finds an expense from any page.
- 13bae8a: Recurring bills are now Repeating bills, and a person confirms each one: nothing posts on its own any more. From its day each month a bill shows as due on Home and at the top of the group's Expenses and Repeating tabs, with "Add it" (the expense form, prefilled, where the amount can change) and "Skip this month". The payer gets one push per due month. Assistants can list, add and skip due bills. Months already billed stay handled.

### Patch Changes

- 903898e: Back returns where you came from: the phone back button and the desktop breadcrumb follow the page you opened this one from (an expense opened from a person's balance goes back to that person), and a page opened fresh still goes back to its usual parent.
- 6b7c4dc: Opening a delete confirmation on an expense or payment no longer stretches the button beside it on wide screens.
- 9fcfb08: "Skip this month" stays on one line on phones, and group emoji in the drawer match the icon size beside them.
- a2b4499: Expense screens lead with icons: Scan receipt, Itemize, Add item, Attach PDF or photo, Download, Record payment, Edit expense and the Receipt heading. Attachment rows without a photo preview show a file or image icon, and Remove item is a compact icon button.
- 1a8d527: A form that can't be saved moves focus to its first bad field and scrolls it
  into view: expenses, payments, repeating bills, groups, members, your name and
  assistant tokens. Selects and chip groups are marked invalid and linked to
  their message like text fields, the expense summary's problems are linked to
  the split or paid amounts they are about, and every error line leads with the
  error icon.
- 5dbf2c6: Half-filled forms survive a reload: the expense form (adding, editing, and
  "Add it" on a due bill), settle up, repeating bills, a new group and Add
  someone keep what you typed for the tab and put it back, for example after
  the phone drops the page while the camera is open. Saving or Discard forgets
  it.
- 57815c7: A group's member count stays on one line in the groups list.
- a408fd9: The group page's actions lead with icons: Settle up, the More menu's items, payment rows, Due bills' Add it and Skip this month, repeating bills and their Edit, Pause and Resume, the Simplify switch, Pay on Venmo, and Rename, Invite and Add to group for members.
- 0b74624: A group page with a long due bill no longer scrolls sideways on phones.
- 505c6f1: The find field and quick find lead with a search icon, empty lists show an inbox icon, Restore an undo arrow, and Home, a person's balance, the install banner and the not found page lead their actions with icons. Errors from an unreachable server show an offline icon.
- da21309: The "Leave without saving?" dialog now dims the whole screen, including the top bar and the navigation rail.
- a92bc86: Icons now come from Lucide by meaning: the navigation, Add expense button, back arrow, row chevrons, More menus (now icon buttons), selected chip and switch checks, and a people icon for a group without an emoji.
- 8ec73b4: Buttons are Material 3 Expressive pills whose corners square off as you
  press them, with a soft tint on hover and focus. Settle up beside a balance
  is tonal, a delete's final confirm is filled red, and Add expense floats as a
  larger rounded button.
- 3e52998: Colors come from a Material 3 scheme generated from divvy's emerald, in
  light and dark: a softer green accent, tinted surfaces and cards, and
  matching error reds.
- adeaaa0: Text fields and pickers are Material 3 outlined fields that turn a thicker
  green on focus and red when something needs fixing. Chips are smaller with a
  check when selected (Activity's filters included), cards are flat with the
  Home balances card lifted, list rows tint on hover and press, and loading
  placeholders shimmer gently.
- c818894: A group's Expenses, Balances, Recurring and Members are Material 3 tabs: the
  current one is green with a bar under its label.
- 7a2a6da: The app shell is Material 3 Expressive: the top bar takes a tone once you
  scroll, the phone bar's pill springs open under the current destination,
  and the rail and drawer sit on calm surfaces. Add expense shrinks to its icon
  while you scroll down a list and comes back on the way up. Toasts are
  snackbars, Leave without saving and delete confirms are dialogs with text
  actions, and the forms' Save sits in a docked toolbar. From 1200px only
  Home, a group and Activity use the full width; other pages stay a readable
  column, and an expense or payment marks its group in the drawer.
- 06452d4: Itemize, Simplify and the notification settings share one Material 3 switch:
  its handle grows and shows a check when on, and springs across as you flip
  it.
- 7f31812: The phone status bar and the installed app's title bar and splash match the
  new page surface, light and dark.
- 4395c45: Text follows the Material 3 type scale: Home's balance sentence is larger,
  page and dialog titles share one bolder Nunito headline, list titles and
  button labels use their M3 sizes.
- 748fe37: One name per action: "Settle up" opens the payment form and "Record payment" submits it; one off spending is an "expense" everywhere, and save buttons say what they save.
- 06564bd: Opening divvy with no connection shows a page saying it needs one, with
  Retry, instead of the browser's error page. Pages still always come fresh
  from the network when there is one.
- ec2d8b6: The floating Add expense button is the one way to add an expense on Home, Groups and a group page; the duplicate buttons in the page are gone.
- c2b7634: Actions that read as plain text now look like buttons: Remove on an item,
  Several people paid and One person paid, Scan receipt and Export CSV are
  outlined buttons, and a member row's overflow is an outlined More button
  instead of a bare ⋯ glyph.
- 6445a3e: Profile's actions lead with icons: Copy link, Add another email, Copy and Create token, Install, the device's notifications switch, Check for updates, Switch person and Sign out.
- c80ce51: Profile shows its name and groups its settings under Account (name, Venmo, sign-in emails), This device (install, notifications, updates and version) and Advanced (assistant access), with Sign out last.
- 6dd24c3: Errors lead with an error icon, delete and remove buttons with a trash or cross, Reload with a refresh icon, and the toast's Undo with an undo arrow.
- b10b2e8: Every page starts with a "Skip to content" link for keyboards: it shows on
  focus and jumps past the app bar and navigation to the page itself.
- d075f19: Pages check what the server sends back before using it: an answer in a shape
  an open page doesn't expect (after an update) says to reload the page instead
  of showing wrong or empty values.
- 0d44721: An expense edit can be undone from the Activity page: "Undo this edit" puts
  the title, amounts, items, payers and shares back as they were, while that
  edit is still the latest change to the expense. Assistants get the same
  through the `undo_expense_edit` tool.
- 0c7a69a: Every activity row opens something: deleted items open Recently deleted, recurring and member changes open their group tab. Balance sentences keep their spaces, Find no longer wraps, and the recurring "include this month" question shows in full on phones.
- c410a6a: Requests turned away before their body is read (a bad MCP token) end cleanly instead of logging a workerd stream error.

## 0.4.0

### Minor Changes

- 26dc83f: Chores: a group can turn on a Chores tab for jobs that rotate, like dishes
  and trash. Each chore shows who's up and the schedule, turns can be swapped,
  time away skips someone until they're back, and a push says when your turn
  starts (Profile has a switch for it).
- c971729: Every group's Expenses tab has an Export CSV link that downloads the group's
  expenses, payments and balances — cents as dollars, dates as written, quotes
  where commas need them — for taxes, rent ledgers or anything else that wants
  a spreadsheet.

## 0.3.0

### Minor Changes

- a3dd541: Installing divvy on Android shows screenshots of the app. Long-press the app
  icon for Add expense and Settle up shortcuts. Share a receipt photo from your
  gallery to divvy to start an expense with it; divvy reads the items when
  receipt scanning is on.

### Patch Changes

- a3dd541: The installed app and Chrome's toolbar use divvy's green (mint in dark mode)
  as the theme color.

## 0.2.0

### Minor Changes

- 3b91bc9: Profile shows which version you're on and offers an update when a newer one
  has been deployed since the app was opened.
- 3b91bc9: divvy now offers to install itself: a dismissible card on Home and an Install
  button in Profile (on iPhone and iPad, the Add to Home Screen steps). It can
  also send push notifications when someone adds an expense you're on or
  records a payment to or from you. Turn them on per device in Profile, which
  also has switches for each kind; the installed app offers them once too.

### Patch Changes

- 3b91bc9: The installed app on Android now opens full screen, so no white system
  navigation bar shows under it; swipe from the edge to bring the system bars
  back.

## 0.1.1

### Patch Changes

- 01854c8: On Android, the installed app no longer forces its green theme color onto the
  system navigation bar; the bar follows the phone's light or dark theme.

## 0.1.0

### Minor Changes

- 666c205: divvy runs on Cloudflare Workers: one Durable Object holds the database, R2
  keeps receipts and attachments, Workers AI reads receipts, and a daily cron
  bills recurring expenses. Deploy your own with the Deploy to Cloudflare
  button.
