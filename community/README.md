# Community sync

Fretted shares bar markers for exact score and recording pairs. A contributor
can include a public link to the tab so others can find it from the recording.
The Worker uses D1 (`DB`) for metadata and an optional project library backed by
private R2 objects (`SCORES`). The app works offline without these services.

## Stored projects

Migration `0008.sql` adds tables for optional musical fingerprints, private
projects, published editions, votes, reports and removal records. Existing
marker-only entries remain separate. Use **Match reformatted tabs** on an older
contribution to add hashes for its exact score and selected track.

The local Worker emulates D1 and R2. Production requires an R2 bucket before
deploying this binding. Keep r2.dev and custom public bucket domains disabled.
The Worker streams objects only after checking visibility and requested version.
Account-private storage uses access controls. Operators with storage access can
read the files. There is no client-side encryption.

| POST path | Purpose |
| --- | --- |
| `/v1/cloud-upload` | Authenticated binary project upload. A four-byte big-endian size prefixes the UTF-8 options JSON and the rest is a Fretted project. |
| `/v1/cloud-mine` | All versions owned by the account, paged in groups of 20. |
| `/v1/cloud-search` | Latest visible version per arrangement. Supply `family` for its versions and alternatives. |
| `/v1/cloud-get` | Download a public or owned project by `id` and `digest`. |
| `/v1/cloud-remove` | Delete an owned copy by `id` and `digest`. |
| `/v1/cloud-vote` | Set a vote for another author's version. Use 0 to retract. |
| `/v1/cloud-report` | Report a public version with a reason. |
| `/v1/cloud-reports`, `cloud-dismiss`, `cloud-moderate` | List reports, dismiss reports or remove a public version. Requires a fresh admin GitHub session. |

JSON cloud requests take `version: 1` and up to 8 KiB. Uploads require an explicit
private or public access mode. The service limits scores to 4 MiB and projects to
24 MiB. Each account can store 500 projects and up to 256 MiB across versions.
Private updates require the previous digest. Stale writes return 409. R2 keys
are generated on the server. D1 deletion triggers enqueue retired objects for
cleanup after a write and retry on subsequent writes.

Public submissions require a license, attribution, label and confirmation of
rights. Public-domain declarations also require a public HTTPS source. These
are contributor declarations. The service checks the envelope, sizes, declared
types and digests. It cannot verify ownership or detect every embedded media
file. Open a report from the catalog when a score needs attention. Publication
has no manual approval step. Deleting a version removes its votes and reports.
Earlier versions remain discoverable unless separately withdrawn.

### Global R2 limits

Apply migration `0009.sql` before deploying the Worker, including on installations
without a bucket. The admin screen shows the binding state, reserved storage and
the two daily operation counters. The defaults apply across all users, public
versions and private backups managed by this database.

| Limit | Default | When reached |
| --- | ---: | --- |
| Simultaneously reserved bytes | 7,500,000,000 (7.5 decimal GB) | New uploads return 507 until enough space is released. |
| PUT attempts per UTC day | 1,000 | Uploads return 429 with `limit: "uploads"`. |
| GET attempts per UTC day | 20,000 | Downloads return 429 with `limit: "downloads"`. |

Daily operation budgets roll over at 00:00 UTC. Reads and writes are counted
before the R2 call, including failed attempts. Each file needs free capacity for
the whole upload while the previous version still exists. Uncommitted and queued
objects keep their reservations until cleanup confirms deletion. An interrupted
Worker can leave a conservative reservation behind. Investigate unreferenced
keys against the bucket before repairing a ledger. Never clear counters to
resolve a failed transfer.

A database operator may lower `max_bytes`, `max_puts` and `max_gets` on the
singleton `r2_budget` row. Set an operation cap to zero to pause that operation.
The limits still permit deletion and catalog access. Keep the bucket private,
dedicated to this Worker and connected to the same D1 ledger. The limits
do not cover other account usage, direct bucket access, Workers or D1 charges.
See [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

## Run locally

Use Node.js 22.19 or newer. From the repository root, start the app in one terminal.

```sh
npm ci
npm run dev
```

In another terminal, run the Worker with its own dependencies.

```sh
cd community
npm ci
npm test
npm run dev
```

The tests use a disposable database. The development command applies the migrations
to a persistent local database in `.wrangler/` and listens on `127.0.0.1:8787`.
No Cloudflare account is needed for either command. When developing inside a container,
forward ports 4173 and 8787 to the same ports on the host.

1. Open [Fretted](http://localhost:4173/), load a score with a recording or YouTube
   video and select **Edit → Community sync**.
2. Select **Allow for this pair** and **Find markers**. A new database has no results.
3. Sign in under **My songs → My contributions** or **Sign in to contribute** in
   the editor. Without provider credentials, run `npm run admin -- invite` from
   `community/` in a third terminal and use **Use a member key**. Keep the key
   private. Only its SHA-256 digest is stored in D1.
4. After syncing the original recording, optionally add a **Tab source**.
   Select **Publish markers** and confirm. Valid submissions appear immediately.
   A second member can vote **Helpful** or **Not helpful**.
5. Search again and choose **Apply markers**. Replacing pinned markers requires
   confirmation. To withdraw a submission, select **Withdraw** in **My contributions**.
   The app supplies its ID automatically.

## Optional sign-in

Each provider is enabled independently when both of its Worker secrets are present.
The deployment uses separate callback pages for the two providers. Register each
URL exactly, including the case of the repository name.

| Provider | Client type | Production callback |
| --- | --- | --- |
| [GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app) | [OAuth App](https://github.com/settings/applications/new) | `https://derhorst.github.io/Fretted/oauth-github.html` |
| [Google](https://developers.google.com/identity/protocols/oauth2/web-server) | [Web application](https://console.cloud.google.com/auth/clients) | `https://derhorst.github.io/Fretted/oauth-google.html` |

Use `https://derhorst.github.io/Fretted/` as the application homepage. Configure
the Google consent screen and audience in the intended Google Cloud project.
For local development, create separate clients using `http://localhost:4173/oauth-github.html`
and `http://localhost:4173/oauth-google.html`. Use the same hostname in the browser.
Set the corresponding variables in the ignored `community/.dev.vars` file and
restart Wrangler. Integration tests supply synthetic credentials and mock both
provider APIs, so they require no external accounts.

For production, apply migrations through `0007.sql` before updating the Worker. Deploy the
Pages callback files and set the following [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
from `community/` using the interactive prompts. Each command publishes a Worker
version. Never put client secrets into Pages, a URL, a chat or a commit.

```sh
npx wrangler secret put GITHUB_CLIENT_ID --env production
npx wrangler secret put GITHUB_CLIENT_SECRET --env production
npx wrangler secret put GOOGLE_CLIENT_ID --env production
npx wrangler secret put GOOGLE_CLIENT_SECRET --env production
```

The browser opens a sign-in window and keeps the PKCE verifier in the original
tab. The callback clears its query string and returns the authorization code via
a same-origin BroadcastChannel. The Worker checks the one-time state, provider,
origin and verifier before the server-side token exchange. State expires after
five minutes. GitHub uses the public account ID and Google requests only
`openid` and uses the UserInfo subject. The Worker discards provider tokens and
stores a hash of the provider and stable ID. Different providers have separate
memberships. An email address cannot link accounts.

The tab keeps a Fretted bearer session in sessionStorage for up to eight hours.
Treat all pages on the same origin as trusted. **Sign out** removes the session
locally and revokes its digest on the server. If offline, only the local copy
can be cleared. Expired attempts and sessions are rejected and cleaned up on
subsequent logins. A member key also creates a short-lived session. The browser
does not save the key. Song names in the overview come from a local lookup
of each exact pair. On another device, unknown pairs show shortened identifiers.

## Administration

The Worker accepts one optional `ADMIN_GITHUB_ID` per installation. The public
repository contains no default owner. The first member gets ordinary access.

1. Configure GitHub sign-in for your own site using the instructions above.
2. Read the numeric `id` from the [GitHub user API](https://docs.github.com/en/rest/users/users#get-a-user).
   Confirm the account by checking its `login` and profile URL.
3. In the [Cloudflare dashboard](https://developers.cloudflare.com/workers/configuration/environment-variables/),
   select your Worker and open **Settings → Variables and Secrets**. Add a text
   variable named `ADMIN_GITHUB_ID` containing only the digits and deploy the
   change. The production Wrangler configuration uses `keep_vars` to preserve
   dashboard variables. For local development use `ADMIN_GITHUB_ID` in the
   ignored `community/.dev.vars` file and restart the local Worker.
4. Sign in with that GitHub account and open **My songs → My contributions →
   Administration** or `songs.html#admin`. The admin window lasts 15 minutes
   from login. Sign out and sign back in to start another window.

The Worker checks the active D1 session, the GitHub login time and the hash
of the configured GitHub subject on every admin request. A Google subject with
the same digits, a member key or a client-supplied role cannot grant access.
Removing the variable disables administration. Changing it transfers access
once the new configuration is active. Protect both the GitHub account and
the Cloudflare deployment. Browser session tokens are bearer credentials.
Use a dedicated site origin if other projects on the same origin are untrusted.

**Contributions** lists current revisions and supports searches by contribution,
member, score, recording, tab URL and video ID. Removal hides a contribution
and its links from public searches. Restoration preserves the normal vote and
visibility rules. Authors can still withdraw a removed contribution. Withdrawn
and superseded revisions cannot be restored by an administrator.

**Members** uses internal identifiers. Blocking ends all sessions for that
membership and hides its contributions. Unblocking allows new sign-ins.
The owner cannot block their own account. The same person may have separate
memberships for different login providers.

Every change requires a reason. **Activity log** records the actor, action,
target, time and reason together with the change in one database transaction.
Keep personal data and credentials out of reasons. The app has no log editing
or deletion endpoint. Operators with direct database access still control D1.

## Automatic publication and ranking

The Worker checks marker order, duration and spacing during submission. Each
interval must average 0.1 to 60 seconds per bar. Invalid submissions return an
error immediately. No human approval is needed. Older unpublished submissions
stay private. Marker submissions provide no audio for checking musical accuracy.

Each author has one visible revision per pair. A replacement retires the previous
revision. Duplicate timelines are compared to the millisecond. Withdrawing a
rated timeline cannot reset its votes by resubmitting it unchanged. Withdrawal
leaves the record in D1, keeps earlier revisions private and does not change
copies already imported by others.

Each other member can cast one changeable vote. Trust starts at 50% and is
calculated as `(up + 2) / (up + down + 4)`. Suggestions with at least three
negative votes and at least twice as many negatives as positives disappear from
both searches. The opposite threshold earns the community recommendation.
Authors can still see their own results in **My contributions**.

The ranking gives trust 80% and timing quality 20%. Quality measures how much
of the recording the markers cover (60%) and how densely the bars are marked
(40%). The Worker ranks all visible results before selecting the top ten.
The editor preselects the best local fit. **Apply markers** is always explicit.

## Search and import

**My songs → Community** opens the public catalog without signing in. The
Worker returns visible contributions with a public name, tab link or YouTube
ID. It selects the highest-ranked matching revision for each score and recording
pair. Enter title or artist words in any order, a tab URL, or a YouTube link
or ID. The browser removes query parameters from pasted page links and extracts
video IDs from YouTube URLs. An empty query browses the catalog.

Choose **Import** to reuse a matching local score. The import screen always
offers both file selection and a text box. Shared song details and a linked
video are prefilled even if a single score differs from the original. You can
edit these suggestions. The app checks the score and recording IDs and looks up
the selected revision again before importing markers. Existing sync maps take
priority. Related videos need separate timing. The marker catalog serves links and metadata only. It never fetches the linked pages, tabs or recordings.

Authors can opt into **Share title and artist in community search** when
publishing, or add, edit and remove the public name under **My contributions**.
A public name requires a title and allows an optional artist, up to 200 characters
each. Removing the name keeps any shared links searchable. Migration `0007.sql`
leaves existing names empty. Personal searches in **My contributions** also
match local song names and IDs. Those search terms stay in the browser.

## Tab sources

**My songs → Add song → Find tabs for a recording** works without signing in.
Choose a file or enter a YouTube link. **Find tabs** sends only the recording
hash or video ID. The results include up to ten distinct public links, their
score hashes and the votes on the corresponding timing suggestions. Choose
**Import** on a result to keep your recording selected for either file or
text import. Different encodings of the same recording have different hashes.

Share only public HTTPS pages. The full URL, including any query string, is
public. The Worker checks the URL format without fetching the page. Links
open only when clicked. **My contributions** lets the author add, change
or remove a public link independently of the markers and votes.

### Related YouTube videos

Under **My contributions**, choose **Add YouTube link** on a published
submission. **Publish YouTube link** shares just the video ID. Each submission
can have up to ten related videos. **Remove link** removes one reference.
If the submission has a tab source, searching by a related video also returns
that source. Exact matches come first. Related results are labelled separately
because their markers belong to the original recording. Marker lookup always
requires the exact recording ID. Saving videos in the local library is independent
of these public links.

## Data and API

The editor requires consent for each pair. A lookup sends a score SHA-256 hash and
a recording SHA-256 hash or `youtube.VIDEO_ID`. These IDs can reveal the song.
A submission can also include hashes of the musical content and beat grid,
recording duration, marker data and any optional
tab link or public song name after confirmation. The client excludes files,
acoustic fingerprints, practice history and high scores. Closing **Community sync** or revoking consent
cancels pending editor requests. Account sign-out is separate. Neither action can
undo a completed write.

All marker and account routes take JSON via POST with `version: 1` and an allowed browser origin.
Requests are limited to 128 KiB. Managing contributions and voting require an individual
`Authorization: Bearer <64 hex characters>` credential. Browser origin checks
do not establish identity. The Worker rate limits requests per IP and writes per member.

| Path | Additional fields | Result |
| --- | --- | --- |
| `/v1/fingerprint` | `id`, `scoreId`, `print` | Attach musical hashes to an owned marker contribution once |
| `/v1/find` | `scoreId`, `recordingId`, optional revision `id` | Up to ten ranked suggestions or the selected visible revision |
| `/v1/search` | `query` (up to 160 characters and 16 terms), optional zero-based `page` | Up to 15 public matches and a `more` flag |
| `/v1/sources` | `recordingId` | Up to ten distinct tab links with score IDs and votes |
| `/v1/providers` | None | List of configured providers |
| `/v1/login` | `provider`, `challenge` | Authorization URL and single-use state |
| `/v1/exchange` | `provider`, `state`, `code`, `verifier` | New Fretted session |
| `/v1/key` | Member key in Authorization | New Fretted session |
| `/v1/logout` | Session in Authorization | Revoke this session |
| `/v1/mine` | Optional `cursor` with `createdAt` and `id` | Up to 20 of the member's submissions, newest first, with status and votes |
| `/v1/admin-list` | `view` of `contributions`, `members` or `history`, optional `query` and zero-based `page` | Up to 20 rows for the authorized owner |
| `/v1/admin-change` | `action` of `block`, `unblock`, `remove` or `restore`, target `id`, `reason` | Apply and log one authorized change |
| `/v1/submit` | Both IDs, `duration`, `anchors`, optional `tabUrl`, `listing` and `print` | Published revision ID |
| `/v1/listing` | `id`, `listing` (title and optional artist, or null) | Set or clear the public name of the author's visible revision |
| `/v1/source` | `id`, `tabUrl` (HTTPS link or null) | Set or clear the source on the author's visible revision |
| `/v1/video` | `id`, `videoId`, boolean `remove` | Add or remove a related YouTube video on the author's contribution |
| `/v1/vote` | `id`, `rating` of 1 or -1 | One changeable vote per member, excluding the author |
| `/v1/withdraw` | `id` | Revocation by the original author |

Each anchor has a zero-based performance `bar` including repeats, and `seconds`
from the beginning of the original recording. Both increase strictly. Optional
fields are `confidence`, `scoreOrigin` and `uncertain`. The client checks the local
score and duration, ranks suggestions by quality and votes, and applies them only
on request. Local matching stays available if the Worker fails.

## Production

The `production` environment in `wrangler.jsonc` binds the Worker at
`https://fretted-community.der-horst.workers.dev` to the EU database
`fretted-community`. It has separate [rate limit namespaces](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
and accepts the browser origin `https://derhorst.github.io`. GitHub Actions tests
both configurations on disposable local databases before deploying the static site.
The Worker and remote migrations are deployed separately.

Run these commands from `community/` in the Dev Container. Use the existing
Cloudflare account and check the target before applying any migrations.
If Wrangler cannot select the account automatically, set `CLOUDFLARE_ACCOUNT_ID`
in the container shell to the account ID shown in the Cloudflare dashboard.

```sh
npx wrangler login --device --scopes account:read user:read workers_scripts:write d1:write
npx wrangler whoami
npx wrangler d1 list
npx wrangler d1 migrations list DB --env production --remote
npx wrangler deploy --env production --dry-run
```

For a new installation only, verify that the Worker and database names are free.
Create the database with `npx wrangler d1 create fretted-community --jurisdiction eu --no-update-config`
and set `env.production.d1_databases[0].database_id` to its UUID. Choose the
[database jurisdiction](https://developers.cloudflare.com/d1/configuration/data-location/)
when creating the database. Leave the local development binding unchanged.

For the first deployment of stored scores, enable R2 and use credentials that
allow R2 bucket creation. Verify the configured private bucket and jurisdiction.
Create it once if missing.

```sh
npx wrangler r2 bucket create fretted-scores --env production --jurisdiction eu --no-update-config
```

Review the [pending migrations](https://developers.cloudflare.com/d1/reference/migrations/),
then deploy and check the URL printed by Wrangler.

```sh
npm run migrate:production
npm run deploy:production
npm run smoke -- https://fretted-community.der-horst.workers.dev
```

The smoke check sends random hashes, checks a preflight and lookup, and verifies
that a foreign origin and an unauthenticated write are rejected. It needs no member
key. The local admin CLI cannot manage the production database. Production writes
require an active production member.

The Pages workflow for `derhorst/Fretted` selects this Worker by default.
Forks must set the repository Actions variable `FRETTED_COMMUNITY_ORIGIN` to
their own HTTPS Worker origin without a trailing slash and configure their
Pages origin in `APP_ORIGINS`. Keep credentials out of the build.
