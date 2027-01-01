# Community sync

Fretted can share reviewed bar markers for an exact pair of score and recording IDs.
The Worker uses a D1 binding named `DB`. The app works offline without this service.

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
3. To contribute, run `npm run admin -- invite` from `community/` in a third terminal.
   Copy the local key once and keep it private. Only its SHA-256 digest is stored in D1.
4. After syncing the original recording, open **Contribute with a member key**,
   paste the key and select **Submit markers**. Confirm and save the submission ID.
5. Inspect and publish the proposal locally with the commands below. Search again,
   choose a suggestion and select **Apply markers**. Replacing pinned markers requires
   confirmation. Use a second member key to try voting.

## Local review

Run these commands from `community/`. Replace the placeholders with the IDs printed
by the tools. The admin CLI uses local bindings only.

```sh
npm run admin -- queue
npm run admin -- inspect PROPOSAL_ID
npm run admin -- publish PROPOSAL_ID
npm run admin -- hide PROPOSAL_ID
npm run admin -- disable MEMBER_ID
```

The queue includes pending and flagged published proposals. Check the timeline,
recording version and reports before publishing. Reports do not automatically hide
a proposal. Authors can use the submission ID and their key to withdraw a proposal.
Withdrawal marks it as revoked and prevents republication. It leaves the record in
D1 and does not affect local copies previously imported by others.

## Data and API

The editor requires consent for each pair. A lookup sends a score SHA-256 hash and
a recording SHA-256 hash or `youtube.VIDEO_ID`. These IDs can reveal the song.
A submission also includes recording duration and marker data, after separate
confirmation. The client excludes files, names, labels, acoustic fingerprints,
practice history and high scores. Closing **Community sync** or revoking consent
cancels requests and clears the key in the panel. It cannot undo a completed write.

All routes take JSON via POST with `version: 1` and an allowed browser origin.
Requests are limited to 128 KiB. Write operations require an individual
`Authorization: Bearer <64 hex characters>` credential. Browser origin checks
do not establish identity. The Worker rate limits requests per IP and writes per member.

| Path | Additional fields | Result |
| --- | --- | --- |
| `/v1/find` | `scoreId`, `recordingId` | Up to ten recent published proposals with vote totals and no author data |
| `/v1/submit` | Both IDs, `duration`, `anchors` | Pending revision ID, linked to the author's previous revision |
| `/v1/vote` | `id`, `rating` of 1 or -1 | One changeable vote per member, excluding the author |
| `/v1/report` | `id`, `reason` of `timing`, `wrong-recording` or `spam` | One changeable report per member |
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
require an active production member, and new proposals require manual review.

The Pages workflow for `derhorst/Fretted` selects this Worker by default.
Forks must set the repository Actions variable `FRETTED_COMMUNITY_ORIGIN` to
their own HTTPS Worker origin without a trailing slash and configure their
Pages origin in `APP_ORIGINS`. Keep credentials out of the build.
