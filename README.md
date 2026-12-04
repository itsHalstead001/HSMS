# Halstead SHG Management System

A server-rendered, role-based application for managing a Self-Help Group’s membership, meetings, documents and financial records. The application uses Node.js, Express, EJS and MySQL.

## Requirements

- Node.js 20 or newer
- MySQL 8.0.16 or newer
- npm

## Local setup

1. Create a MySQL application user with permission to create tables and indexes in the application database. For example, from a privileged MySQL account:

   ```sql
   CREATE USER 'hsms_app'@'localhost' IDENTIFIED BY 'use-a-unique-strong-password';
   GRANT ALL PRIVILEGES ON hsms.* TO 'hsms_app'@'localhost';
   ```

2. Copy `.env.example` to `.env` and replace the database credential placeholders with your own values. Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Session cookies are automatically marked secure in production; for local HTTPS in development, set `SESSION_COOKIE_SECURE=true`. If TLS terminates at a trusted reverse proxy, set `TRUST_PROXY=1`.
3. Install dependencies and initialize the schema:

   ```sh
   npm install
   mysql -u root -p < database.sql
   npm run migrate-meeting-finance
   npm run migrate-attendance-fines
   npm run migrate-meeting-management
   npm run migrate-registration-fees
   npm run migrate-member-accounts-expenses
   ```

   The migrations add meeting-linked payment categories, four subgroups, member-level subgroup records and aggregate cashbooks, attendance-fine tracking, canceled weekly-meeting occurrence tracking, registration-fee eligibility, account-level membership and finances, and subgroup expense approvals to existing databases. Grant the application database user permission to alter the `hsms` schema when running the migrations. Existing members retain their current subgroup assignment as account 1; new members cannot be assigned until the configured registration fee is paid in full.
4. Create or update the chairperson account. Set `CHAIRPERSON_USERNAME`, `CHAIRPERSON_FULL_NAME`, and `CHAIRPERSON_PASSWORD` in the private `.env` (the `.env.example` file documents these fields), then run:

   ```sh
   npm run create-admin
   ```

   The password must be at least 12 characters and no more than 72 UTF-8 bytes. The command stores only a bcrypt hash. It creates the initial chairperson if none exists; if exactly one exists, it updates that account and signs out its existing sessions. If all three chairperson variables are left unset, the command prompts for the account details instead. Replace all template values before running it; never use a shared or publicly committed default password.
5. Start the server:

   ```sh
   npm start
   ```

   Open `http://localhost:3001`.

For development, `npm run dev` starts the server with nodemon.

## Roles

- **Chairperson:** group oversight, member and officer administration, settings, meetings, documents, financial reports and loan approvals.
- **Secretary:** member registration and contact maintenance, meetings, attendance and documents. Financial information is not shown in member profiles or dashboards.
- **Financial Secretary:** receives group-level totals for fines, socials, savings, loan returns and loans taken. Member-level financial records, loans and the transaction ledger are not available to this role.
- **Treasurer:** loan applications and review, member-level cashbooks, disbursements, repayments, expenses and reports.
- **Subgroup Chairperson:** views and updates member profiles and meeting financial records for their assigned subgroup only, processes subgroup loan applications, corrects or clears erroneous entries with an audit history, and explicitly submits calculated subgroup totals to the Financial Secretary.
- **Subgroup Secretary:** views the member directory for their assigned subgroup, records subgroup attendance and meeting notes, and uploads meeting expense receipt images for review; cannot access member finances.

The Chairperson creates subgroup officer accounts and assigns each to subgroup A–D. Each subgroup can have at most one active Subgroup Chairperson. The Membership Secretary assigns new members to subgroups only after their full registration fee is paid, and can update existing assignments. Partial fee payments are ledgered; the Chairperson, Treasurer, or Secretary can record later payments. Members with a balance cannot be assigned to a subgroup, receive a loan, or have other member-level financial entries recorded. Every page and write action is protected on the server by role middleware and subgroup-scoped database conditions. All state-changing forms include a session-bound CSRF token. Sessions are stored in MySQL through the application's shared connection pool rather than process memory.

## Thursday meetings and cashbooks

The system automatically creates the next eight weekly Thursday meetings (10:00 by default) without duplicating an existing meeting on the same date. The meeting form defaults to the next Thursday; officers can change the date and time for a special meeting.

At each meeting, Subgroup Secretaries record attendance and meeting notes for each member account in their subgroup. Members marked present or excused can have their fine, social, savings and loan-return records updated; members marked absent are locked from other meeting transactions and assessed a KES 200 unpaid absence fine. The subgroup chairperson marks an outstanding fine paid from a cashbook meeting; the receipt is recorded as fine income in that payment week, not the week of the absence. Correcting an unpaid absence to present or excused voids the outstanding fine. Subgroup Chairpersons submit the week's totals; edits and clears remain in the revision/ledger audit history and flag submitted totals for resubmission. Approved expenses reduce the cash carry-forward and are included in submissions and reports. Opening carry-forward plus fines, socials, savings and loan returns, less loans taken and approved expenses, gives the closing carry-forward for the next meeting. The Chairperson and Treasurer also have an account-level group cashbook and can view the individual transaction ledger.

Members may hold multiple numbered accounts within a subgroup and accounts in more than one subgroup. Contributions, attendance, loans, repayments and reports are tracked against the specific account. A loan application cannot exceed three times that account's savings. A member must clear any active loan before receiving another, and cannot receive another disbursement in the same Monday–Sunday week from another account or subgroup.

Chairpersons can edit meeting details and reschedule meetings. Rescheduling recalculates cashbook carry-forwards while preserving the original timestamps on ledger transactions. A meeting can only be deleted if it has no attendance, minutes, subgroup records or financial activity; deleting or moving a future Thursday occurrence prevents that old occurrence from being automatically recreated.

After a Subgroup Chairperson saves or clears a member account's meeting record, HSMS sends that member an SMS with the meeting date, subgroup, fine, social, savings, loan return, loan taken and total paid. The total paid excludes loan disbursements. Configure `GALATEXT_API_KEY`, `GALATEXT_API_URL`, `GALATEXT_SENDER_ID` and `GALATEXT_DEFAULT_COUNTRY_CODE` in the private `.env` file to enable delivery. The API URL defaults to `https://api.galatext.com`, and the default country code is `254`, so Kenyan numbers entered as `0712345678` or `712345678` are converted to the international format required by the integration. Galatext receives the recipient number without the leading plus sign. Use a sender ID approved for your Galatext account. SMS delivery requires an active Galatext account with sufficient SMS credits. If an SMS delivery error occurs, the member's financial record remains saved; correct the contact or configuration and save again to retry.


The Financial Secretary, group Chairperson and Subgroup Chairperson can choose a weekly, monthly, quarterly or yearly PDF report and select a date within that period. Group and subgroup report totals use submitted figures for the selected period; subgroup reports additionally include account-level detail for their assigned subgroup. If a subgroup has made changes since submitting, its report indicates that detail rows may show newer draft records. Receipts require separate Chairperson and Financial Secretary approvals. Receipt OCR runs locally using Tesseract; the default Docker image installs it. For a non-Docker host, install Tesseract and set `TESSERACT_PATH` to its executable. Uploaded receipt images and extracted text are reviewed and corrected by the approvers before approval; only dual-approved expenses post to the ledger and trigger subgroup SMS notifications. SMS errors are stored and can be retried from the expense audit page.

Password fields include a show/hide control. Officer account creation also displays a live strength estimate; server-side password requirements remain enforced.

## Financial records and loan calculations

Every recorded fee, contribution, disbursement, repayment and expense has a distinct row in the central `transactions` ledger. The ledger amount is always positive; the transaction type determines whether it is income or expenditure.

Loan interest uses annual simple interest: `principal × annual rate × term months ÷ 12`. Disbursement creates an equal monthly repayment schedule, with any rounding remainder assigned to the final installment. Repayment entries are applied to the earliest unpaid installments and cannot exceed the outstanding balance. Loan and ledger writes are committed together in database transactions.

The ledger is the authoritative financial audit trail. Corrections void the superseded transaction and preserve prior values in revision history; do not hard-delete ledger entries directly.

Chairpersons can deactivate or delete other officer accounts and can reset an officer's password. Passwords are stored as bcrypt hashes and cannot be viewed or recovered; a reset creates a new password and signs out the target account's existing sessions.

To clear financial test data while preserving accounts, members, meetings, attendance and subgroup meeting notes, run `npm run reset-financial-test-data` with `CONFIRM_FINANCIAL_DATA_RESET=YES` set in the environment. This permanently deletes loans, repayments, schedules, contributions, transactions, cashbooks, subgroup submissions and financial revision records, resets registration-fee payments and the opening balance, and unassigns members who then have an unpaid registration-fee balance.

## Deployment

Deploy to a Node.js host with Node 20+, a reachable MySQL 8 database, and persistent storage for uploaded group documents. Configure the environment variables from `.env.example`; never commit `.env` or real credentials in `.env.example`. Run the schema script once before first startup, create the initial chairperson, then start with `npm start`. Configure the host's liveness probe at `/livez` and readiness probe at `/readyz` (`/readyz` checks MySQL availability). Dynamic requests are limited to 600 per IP per 15 minutes, with sign-in attempts separately limited to 10; this in-memory limiter is for a single application process and needs a shared store if the app is horizontally scaled. Terminate HTTPS at the host or a trusted reverse proxy, set `SESSION_COOKIE_SECURE=true`, and use `TRUST_PROXY=1` only behind a trusted single proxy hop. The process handles `SIGTERM` and `SIGINT` for graceful shutdown.

The repository includes a production Docker image definition. Build it with `docker build -t hsms .`, then run it with the required environment variables and a persistent mount for `/app/storage`; configure `DB_HOST` to reach MySQL from inside the container (not `localhost`). The image runs as a non-root user and checks `/readyz`. GitHub Actions runs tests, audits production dependencies and builds the image on pushes and pull requests. It does not deploy automatically because deployment credentials and target hosting are environment-specific.

Document uploads are stored outside the public web root. The host must preserve the configured `UPLOAD_DIR` across restarts and deployments, or provide a persistent mounted volume. Back up the database and document directory together and test restoring them. TLS termination, WAF/DDoS protection, centralized logging/metrics/alerts, backup retention, and any load balancer or shared rate-limit store must be configured by the hosting environment. This app is a server-rendered monolith; distributed queues, service discovery, sharding, multi-region failover, WebSockets and Kubernetes are not required for its current workflows. Dynamic page responses are intentionally not cached because they contain role-specific and financial data; only public static assets use browser caching.

## Configuration

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port; defaults to `3001`. |
| `TRUST_PROXY` | Set to `1` when behind a trusted reverse proxy. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | MySQL connection settings. |
| `DB_CONNECTION_LIMIT` | MySQL pool size; defaults to `10`. |
| `SESSION_SECRET` | Session signing key; at least 32 characters in production. |
| `SESSION_COOKIE_SECURE` | Set to `true` when the app is served over HTTPS. |
| `UPLOAD_DIR` | Private document storage; defaults to `storage/documents`. |
| `MAX_UPLOAD_MB` | Maximum document size; defaults to `10`. |

## Project layout

```text
app.js                 Express routes, authorization and business logic
database.sql           MySQL schema, indexes and default group settings
scripts/create-admin.js Interactive first-chairperson setup
scripts/migrate-meeting-finance.js Existing database migration for meeting and subgroup cashbooks
scripts/migrate-meeting-management.js Existing database migration for canceling weekly meeting occurrences
scripts/migrate-registration-fees.js Existing database migration for registration-fee eligibility
src/db.js              mysql2 connection pool
src/mysql-session-store.js MySQL-backed express-session store
src/meeting-cashbook.js Thursday schedule and cash arithmetic helpers
src/registration-fee.js Registration-fee completion and remaining-balance calculations
src/subgroup-cashbook.js Group aggregation and cash carry-forward calculations
views/                 EJS server-rendered pages and shared layout
public/                Custom responsive CSS and small vanilla JS helpers
```
