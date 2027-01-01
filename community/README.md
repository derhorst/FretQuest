# Optional community service

The static site has no configured endpoint. Do not send project files, library contents,
fingerprints, paths, private labels or progress to this service. Even exact content
identifiers can reveal what someone practices. Require explicit permission before
searching and separate confirmation for each submission. Removing consent must
disable the provider and cancel outstanding requests.

The proposed D1 migration separates musical works, arrangements, recording IDs,
immutable synchronization revisions, votes and reports. The first protocol supports
only exact pairs. Supply an authenticated, bounded POST transport to
`community(send, consent)` in `src/sync/community.ts` and register it in
`Editor.matchProviders` after opt-in. Supported operations are

- `find` takes version 1, scoreId and recordingId. Return at most ten published rows
  with those fields plus id, duration (seconds), anchors, up and down. An anchor
  uses the zero-based **performance** bar index, including repeated occurrences.
- `submit` adds duration and anchors to the pair. Return the new opaque proposal
  ID. Content corrections create a new pending revision. Review before publishing.
- `vote` takes version 1, id and rating (+1 or -1). Upsert by the authenticated
  voter and proposal, then aggregate counts on the server.

Before deployment, validate the same bounds and timeline on the server, require
authentication for writes, parameterize SQL, restrict CORS to the deployment
origin, rate limit, bound request and response sizes, add reporting, removal and
moderation controls. Keep D1 bindings and credentials on the Worker. Never expose
author IDs in responses. Use the exact_match index and reject unpublished rows.
The client treats community results as suggestions. An unavailable service must
leave local matching, editing and practice usable.
