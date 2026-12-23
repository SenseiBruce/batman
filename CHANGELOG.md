# Changelog

All notable changes to Jarvis Expense Tracker are documented here.

## Unreleased

- UPI pay links send spaces as `%20` instead of `+`, so the payee name and note don't show plus signs in UPI apps that read `+` as typed.
- The Dashboard has a Payday card while the current month is open. Once a salary, stipend or other monthly income has come in from the same payer twice about a month apart (and is a good part of what came in lately), it shows how many days are left to the next one and the expected date, what came in and went out since the last one, and about how much a day until payday keeps you within what came in. A pay on the last day of a month is expected on the last day of the next, and a pay that has not shown up on its day is shown as late. It stays hidden until such a pay is found, and a pay not seen for 45 days is dropped.
- Budget Settings suggests an amount from what you really spend. Under a category's Budget Amount it says what the category cost on average over the last 3 finished months (8 finished weeks for a weekly budget, or your average month times 12 for a yearly one), and Use fills in that average rounded up to a round number. Only months and weeks since your first transaction count, and spending is counted the way budgets count it.
- Add Transaction's Manual Entry has an Add again row: the entries you added by hand most often in the last 90 days (same payee, amount and expense or income), most used first. Tapping one fills in the amount, payee, category and kind; the date stays as picked and nothing is saved until you press Save. Payments from SMS are left out, since they arrive by themselves.
- Year in review: a new Year button on the Dashboard opens a look back at a whole year (this year so far, or earlier years with the arrows): total spent and number of payments, income and how much you kept, the change from last year over the same stretch (when Jarvis was tracking then), spending month by month with the biggest and quietest month, the biggest single payment, the top five categories and merchants, and Share summary for a short text version. Not counted payments are left out, like everywhere else.
- Transactions warns when a payment looks saved twice: the same amount and payee close together (for example added by hand and then read from the bank SMS, or the same SMS imported twice under slightly different names). Review shows the copies side by side with where each came from; delete the extra copy (after a confirm) or tap Not a duplicate to keep all, and that group isn't shown again. Payments still waiting for review are left out.
- The Dashboard has a No-spend days card: how many days of the month went by without spending, your current no-spend streak (today counts while you haven't spent yet) and the best run of the month, with a dot for each day. Income and Not counted payments don't break a streak, and days before your first transaction aren't counted.
- Split Bills has a Settle up list on the Friends tab: each person's unpaid shares across all splits added up (and netted when you also owe them), with Settle up to mark all of that person's shares paid in one go after a confirm, and Share summary to send who pays whom and where you stand overall. Before, each share had to be marked paid split by split.
- Savings goals can have a target date (when adding a goal, or Set target date on an existing one). The goal then says how much to save a month to get there (a week or a day when the date is close), and whether your pace so far is on track or behind. A goal without a date says when your pace so far would reach it, after its first week. A target date in the past is refused, and a goal whose date has passed says how much is still to go.
- Insights compares each category's spending this month with your usual month (the average of the last three months that had spending): it says when a category is already over its usual month, running faster than usual, about usual, below usual or new. Tap a category to see its own six-month line in Category Trends, and Show top 3 to go back. Amounts there use your currency.
- Transactions has All, Spending, Income and Not counted buttons above the list, to see only your income, only counted spending, or only the payments marked as not spending or income. Export, Copy count and Copy spend follow the choice. Clear Search on an empty list now also resets the filter buttons and fields instead of leaving them showing a filter that is off.
- The Dashboard has a Bills due soon card: subscriptions due in the next 7 days, soonest first, with Today, Tomorrow or In N days, and their total. A due date that has passed is moved on to the next one, so a plan still shows when Subscriptions was not opened. The card is hidden when nothing is due.
- Transactions can carry a note. Add one in Add Transaction or Edit transaction (for example what a payment was for); it shows under the merchant in Transactions, the search box finds words in it, and Export adds a Note column. A blank note removes it.
- The Dashboard has a Cash Flow card: income, spending and what you saved (or overspent) in the month you are looking at, the share of income you kept, and how much more or less you saved than the month before. It uses the same rules as the rest of the app, so a card bill or a move between your own accounts marked as Not spending or income counts as neither. It stays hidden until there is income or spending to show, and reminds you to add income when a month has none.
- Amounts show in the currency you picked in Settings everywhere. Insights (cards, recent transactions, copied summaries and the forecast), Accounts and Transfer, Split Bills, Subscriptions, Custom Reports, Top Merchants, the pending-transaction review, Create Split, Smart Predictions and the Dashboard's daily insight all used to show ₹ whatever the setting. A single payment or balance keeps its paise or cents. UPI payment reminders stay in ₹, since UPI only works in rupees.
- Jarvis chat counts your money the way the rest of the app does. A transaction marked as Not spending or income (a card bill or a move between your own accounts) used to reach the chat as an ordinary expense, so "How much did I spend?" could count a card bill on top of its purchases. The chat now gets each transaction's own calendar day, whether it is spending, income or not counted, and the month totals the app works out itself. It also knows today's date for "this month" questions and answers in your chosen currency instead of always ₹.
- Weekly budgets are real. A category set to Weekly in Budget Settings is tracked Monday to Sunday against its own weekly amount, and the Dashboard has a Weekly Budget card with this week's spending, what's left, a safe daily spend for the days left, each weekly category, and arrows to look at earlier weeks. While the current month is open, a weekly category's card shows this week; in the monthly totals (Dashboard, Budget Analysis, Insights, predictions) it counts for each day of the month, not as a quarter of a monthly budget. Yearly budgets work the same way over 1 January to 31 December. Budget alerts now come per category per week, month or year, at the Alert Threshold set in Budget Settings (75% for a category never set up there), then at 90% and when over; alerts already sent this month are not repeated after the update. Turning Alerts off on the Dashboard or in Budget Settings now turns them off in both places. Rollover carries a weekly budget's leftover into the next week (and a yearly one into the next year) instead of always working by month. Budget Settings shows amounts in your currency instead of always ₹. The weekly period helper no longer gives a wrong end date for a week that crosses into a new month.
- A transaction can be marked as Not spending or income in Edit transaction, for money moved between your own accounts or a credit card bill whose purchases are already counted. It stays in the list (shown as Not counted) but is left out of the Dashboard, budgets, Insights, Custom Reports, top merchants, the calendar, predictions and daily insights, so a card bill no longer counts your spending twice.
- A saved transaction can now be edited: tap its name (or swipe it right) in Transactions to fix the amount, merchant, expense or income, date and category. It checks the same things as Add Transaction, keeps the time of day when you move a payment to another day, and shows the bank SMS it came from. Before, only the category could be changed.
- Changing a transaction's category in Transactions now teaches Jarvis: new SMS from that merchant get the same category. If other saved transactions from the same merchant are in a different category, it offers to move them too (Move them / Just this one). Learned categories also match more carefully: a very short or generic learned name (like "UPI" or "Unknown") no longer gives its category to every payee that contains it, and the most specific learned name wins.
- Impulse Control (wishlist) shows prices in your currency instead of a dollar sign, and Copy summary uses the same format. The Unlocks in countdown now keeps moving while the page is open and shows days for long waits. A wish can be given up while it is still cooling down, any wish can be deleted (✕, after a confirm), and a wish needs a price above 0.
- Savings goals can be deleted (✕ on the goal, after a confirm). A goal needs a name and a target above 0, so a typo can no longer make a goal that shows NaN% or Infinity%. Typing a minus amount takes money out of a goal (never below zero), and a goal that drops under its target is no longer marked completed. Amounts like 1,45,000 are read in full instead of as 1.
- Subscription due dates follow your own calendar. A plan paid just after midnight in India was filed a day early, so its next due date and its renewal reminder came a day early too. A due date that has passed now moves on to the next one when you open Subscriptions, so reminders keep coming without pressing Refresh, and the Next due date shows the right day in every time zone.
- Backups now include your accounts, split bills and friends. Download local backup, Restore from file and cloud Backup/Restore used to leave them out, so a restore on a new phone lost them. Older backup files still restore as before.
- Settings shows how your data is really stored. It used to say "Data Encryption: Active" everywhere. Now it says On on a phone (encrypted with the Android Keystore or iOS Keychain), Partial when some items could not be saved to secure storage and are kept unencrypted, and Off in the browser. It also says that split bills, friends and learned categories are kept in regular app storage.
- Budget Analysis and the monthly budget rollover count every payment of the month. Before, spending on the last day of the month after midnight was left out, and in time zones west of UTC a date the bank sent without a time could fall into the month before.
- Accounts can move money between accounts with Transfer, and tapping an account lets you rename it, fix its balance, change its type, make it the default or delete it (the last account stays). Adding an account with a blank name now says so instead of doing nothing, and a blank balance starts at zero. Transfers refuse zero, negative (or under ₹0.01) and same-account moves and keep balances to the paisa.
- Add Transaction can record income as well as expenses, and takes a date, so cash spent yesterday lands on the right day (future dates are refused). A zero, negative or unreadable amount now shows a message instead of saving or silently doing nothing.
- Pasting a bank SMS into Add Transaction uses the same reader as SMS sync, so lakh amounts, payee names and the date written in the message come through. A message it cannot read shows a message on the screen instead of a pop-up. A pasted SMS that is already in your transactions is not added twice.
- The Transactions month view keeps a transaction dated without a time (from SMS or an earlier day picked in Add Transaction) in its own month in time zones west of UTC; before, one dated the 1st showed under the previous month.
- Data saved on the phone no longer reverts to an older copy. If the phone's secure store failed to save once (for example while no screen lock was set), the app kept the new data in a backup spot but later read the older copy from the secure store, so recent transactions, goals or settings could seem to disappear. The newest copy is now always read and moved back into the secure store.
- The encryption helper reports a wrong PIN or damaged data with a clear message, refuses an empty PIN, and no longer makes two different salts when it is set up twice at once. Encryption and secure storage now have unit tests.
- Payments made late at night now count on the day and month they happened. Before, the app used UTC dates, so in India anything between midnight and 5:30 AM showed under the day before, and on the 1st under the previous month. This covers the Dashboard, Insights, Transactions (list, calendar and date filters), Custom Reports, predictions, daily insights and the monthly budget rollover. Month arrows and month names are also right in time zones west of UTC.
- Budget alerts are sent once per category for each level (75%, 90%, over budget) in a month, instead of again every time the Dashboard opens. Looking back at an earlier month sends none, and a category with no budget set no longer alerts. An alert held back because notifications are off is tried again later instead of being counted as sent.
- Transactions CSV export is safer and easier to open: a merchant name or SMS that starts like a formula can no longer run in Excel or Sheets, dates and times are in your own time zone (a date the bank sent without a time keeps its day), amounts stay numbers, and Excel shows ₹ correctly. In the browser the file downloads, cancelling the share no longer reports a failure, and an empty view says there is nothing to export.
- Subscription renewal reminders stay in step with the list: editing a subscription replaces its reminder instead of adding a second one, deleting it removes its reminder, and found subscriptions get reminders too. Reminders fire at 9 AM the day before the due date in your own time zone.
- Split Bills adds up what a friend owes across all their splits. Before, only their first split counted, so friend totals and reminders could ask for too little.
- Split Bills can send a payment reminder: Remind opens the phone's share sheet with a short message for a friend who owes you. Add your UPI ID once and the message carries a UPI link with the amount filled in.
- UPI links leave out an empty payee instead of sending `pa=`.
- Change PIN now works. It used to report success without saving anything, and wrote both PINs to the log. The PIN is kept as a salted hash in secure storage, and after five wrong tries PIN entry pauses for 30 seconds.
- Settings offers Set PIN when no PIN exists. The lock screen accepts the PIN, so app lock also works on phones without fingerprint or face unlock, and when biometrics are cancelled.
- Bank statement import keeps each transaction on its statement day. In India it put every row on the day before, so the 1st of a month landed in the previous month. Rows are now stored at noon UTC, which keeps the same day in time zones east and west of UTC.
- Statement import reads CSV dates day-first (05/08/26 is 5 August, not 8 May), real date cells in XLSX files, and dates like 05-Aug-2026.
- Statement import works with more banks' column names (Txn Date, Description, Particulars, Debit, Credit), and one row with a blank narration no longer fails the whole file.
- AI categorization of SMS now works: it read the Gemini key from a place Settings never saved it to, so it never ran. It also picks up a newly saved key without a restart.
- The Gemini API key is kept only in secure storage. Plain-text copies that older builds left in localStorage or Preferences are moved over once and deleted.
- Subscriptions finds weekly, quarterly, half-yearly and yearly plans, not only monthly ones; finds a plan among one-off purchases at the same merchant; follows a price rise; and leaves out plans that stopped more than two cycles ago. Month-based plans renew on the same day of the month.
- Subscriptions Refresh no longer deletes subscriptions you added or edited; it adds new finds and updates matching ones with newer payments.
- Settings can restore a file made by Download local backup, with no cloud sign-in. The file is checked first, you confirm what it holds, and keys missing from it are left alone.
- Cloud Restore now brings back subscriptions; Backup saved them but Restore skipped them.
- Remove the seven APK files committed at the repository root (about 66 MB); APKs now come from the Android APK workflow and GitHub Releases.
- SMS import keeps real bank alerts it used to drop: debits that end with an available balance, Paytm receipts with a link, payments to Netflix or Spotify, and payees whose names contain words like "traders" or "deals".
- SMS amounts in lakhs (1,45,000) and with one decimal (412.5) are read correctly; dates like 2025-11-11 and 12-NOV-25 are read from the message.
- Better payee names for UPI handles, credits, auto-debits and NEFT salary credits; anonymized bank SMS fixtures pin each format.
- Fix the Settings About card, which two merged changes left as invalid JSX; it now shows both Copy version and Copy tagline. This had broken `npm run build` and CI on main.
- Android APK is built in CI: pull requests get a debug APK artifact, and `v*` tags publish the APK to GitHub Releases.
- Restore components that were duplicated during stacked PR merges, and clear the review modal timer on close.
- Insights Days Left card can copy remaining days in the month.
- Insights Spending Forecast can copy projected spend, budget, and daily average.
- Insights can copy budget alert lines (category and percent used).
- Wishlist Impulse Control can copy an active-item summary.
- Persist the Transactions merchant search query across reloads.
- Persist the Transactions category filter across reloads.
- Transactions remembers the From/To date range across reloads.
- Transactions remembers min/max amount filters across reloads.
- Transactions can copy the visible (filtered) transaction count.
- Transactions can copy a filtered spend summary (debits, credits, count).
- Settings can copy the default cooldown hours.
- Settings About can copy the app version string.
- Settings About can copy the privacy tagline.
- Budget Analysis card can copy a text summary of spend vs budget.
## [Unreleased]

### Added
- Skip button in pending SMS review to discard false positives
- Persist merchant → category corrections so the next SMS from that merchant is auto-categorized
- Tests for merchant learning and the review modal

- Transaction CSV export now respects the current search, month, and filter selection

- SMS and statement imports skip merchant+amount+day duplicates, even when IDs differ

- Insights "Copy summary" copies a plain-text month report (expenses, budget left, avg/day, MoM, top categories)


- Settings “Download local backup” exports transactions, categories, goals, wishlist, wage, cooldown, and subscriptions as JSON without cloud sign-in


- Subscriptions “Copy summary” copies merchants, cadence, next due dates, and estimated monthly cost
- Savings Goals widget can copy a text summary of progress (saved vs target, completed count).
- Insights Top Merchants card can copy a ranked spend summary to the clipboard
- Dashboard AI Predictions card can copy insight/forecast counts to the clipboard
- Dashboard Jarvis insight card can copy title and message to the clipboard
- Accounts page can copy net worth and account balances as text
- Persist the dashboard/insights selected month (`YYYY-MM`) in `localStorage` so it survives reloads
- Persist the Transactions page month filter (`YYYY-MM`) in `localStorage`
- Persist Transactions list vs calendar view in `localStorage`
- Settings can copy the hourly wage estimate.
- Settings can copy the selected currency (symbol, name, and code).

## 1.1.0 - 2026-08-19

### Added

- Vitest coverage for budget, sync, SMS, Gemini, split, and insight services
- Component tests for Settings API key, PIN, and backup panels
- Page tests for Transactions sync/export toasts and Jarvis chat context
- Structured logger (`src/utils/logger.ts`) and optional Sentry via `VITE_SENTRY_DSN`
- GitHub Actions dependency audit, Dependabot, Docker Compose, and a Dev Container

### Changed

- Firebase web config reads from `VITE_FIREBASE_*` environment variables
- Settings and Insights pages split into smaller presentational components

## 1.0.0 - 2026-01-01

- Initial Jarvis expense tracker (SMS parse, budgets, Capacitor Android app)
