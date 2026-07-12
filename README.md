# Social Media Comment System

A NestJS + Prisma service that retrieves and replies to comments on published social
media posts across **multiple platforms** through a single normalized REST API.

The comment engine (service layer, REST contract, database schema) is platform-agnostic.
Each platform is integrated behind an adapter. **YouTube** is implemented as a real,
live integration (Google OAuth + YouTube Data API v3). **Instagram, Twitter/X, Facebook,
and LinkedIn** are wired in through the same interface as stub adapters that return
deterministic mock data, so the whole system is exercisable end-to-end without every
platform credential.

---

## Table of contents

1. [What it does](#what-it-does)
2. [Tech stack](#tech-stack)
3. [Database schema](#database-schema)
4. [API design](#api-design)
5. [Architecture & relevant code](#architecture--relevant-code)
6. [Major design decisions](#major-design-decisions)
7. [Assumptions](#assumptions)
8. [Run & test locally with stubs](#run--test-locally-with-stubs)
9. [Run & test locally with a real YouTube connection](#run--test-locally-with-a-real-youtube-connection)
10. [Configuration reference](#configuration-reference)
11. [Automated tests](#automated-tests)
12. [How AI tools were used](#how-ai-tools-were-used)

---

## What it does

- **Retrieve comments** for a published post — `GET /posts/:postId/comments`
- **Reply to a comment** — `POST /posts/:postId/comments/:commentId/replies`
- **Multi-platform** — one adapter interface, one factory; adding a platform is additive
- **REST API** — normalized request/response contract regardless of the underlying platform
- **Connect a platform account** via OAuth — `GET /auth/:platform/connect`
- **Register a published post** to attach comments to — `POST /posts`

Supporting capabilities that make the above production-shaped rather than a toy:

- Hybrid **sync-on-read cache** with per-platform TTL
- **Write-through** replies (post to the platform first, persist locally only on success)
- **OAuth token encryption at rest** (AES-256-GCM) and **transparent token refresh**
- **Signed, expiring OAuth state** (HMAC) to protect the callback against CSRF/replay
- **Fail-fast environment validation** at boot
- Consistent **upstream error mapping** (platform failures → `502`, auth failures → `401`)

---

## Tech stack

| Concern | Choice |
|--------|--------|
| Language / runtime | TypeScript, Node.js |
| Framework | NestJS 11 |
| ORM | Prisma 6 |
| Database | PostgreSQL 16 (via Docker Compose) |
| HTTP client | axios (wrapped in `PlatformHttpClient`) |
| Validation | `class-validator` / `class-transformer` |
| Tests | Jest (`@nestjs/testing`) |

All routes are served under the global prefix **`/api/v1`**.

---

## Database schema

Defined in `prisma/schema.prisma` (PostgreSQL). The model is deliberately
**platform-scoped**: every post and comment belongs to exactly one platform.

```prisma
enum SocialPlatform {
  YOUTUBE
  INSTAGRAM
  TWITTER
  FACEBOOK
  LINKEDIN
}

enum PublishedPostStatus {
  PUBLISHED
  FAILED
  DELETED
}

model PlatformAccount {
  id             String          @id @default(uuid())
  platform       SocialPlatform
  externalId     String          // stable platform account/channel id
  displayName    String
  accessToken    String          // encrypted at rest (enc:v1: prefix) when set via OAuth
  refreshToken   String?         // encrypted at rest
  tokenExpiresAt DateTime?
  createdAt      DateTime        @default(now())
  updatedAt      DateTime        @updatedAt
  publishedPosts PublishedPost[]

  @@unique([platform, externalId])
}

model PublishedPost {
  id                String              @id @default(uuid())
  platformAccountId String
  platformAccount   PlatformAccount     @relation(fields: [platformAccountId], references: [id])
  platform          SocialPlatform
  externalPostId    String              // native content id (e.g. YouTube videoId)
  publishedAt       DateTime
  status            PublishedPostStatus @default(PUBLISHED)
  commentsCache     CommentCache?
  comments          Comment[]
  createdAt         DateTime            @default(now())
  updatedAt         DateTime            @updatedAt

  @@unique([platform, externalPostId])
  @@index([platformAccountId])
}

model Comment {
  id                String        @id @default(uuid())
  publishedPostId   String
  publishedPost     PublishedPost @relation(fields: [publishedPostId], references: [id], onDelete: Cascade)
  externalCommentId String        // id on the platform
  parentCommentId   String?
  parentComment     Comment?      @relation("CommentReplies", fields: [parentCommentId], references: [id])
  replies           Comment[]     @relation("CommentReplies")
  authorName        String
  authorExternalId  String?
  content           String
  platformCreatedAt DateTime
  isReply           Boolean       @default(false)
  createdAt         DateTime      @default(now())
  updatedAt         DateTime      @updatedAt

  @@unique([publishedPostId, externalCommentId])
  @@index([publishedPostId])
  @@index([parentCommentId])
}

model CommentCache {
  id              String        @id @default(uuid())
  publishedPostId String        @unique
  publishedPost   PublishedPost @relation(fields: [publishedPostId], references: [id], onDelete: Cascade)
  fetchedAt       DateTime
  expiresAt       DateTime      // sync-on-read freshness window
  lastSyncedAt    DateTime      // reserved for future background sync
}
```

Relationship overview:

```
PlatformAccount ──< PublishedPost ──< Comment (self-referential: parent ──< replies)
                          │
                          └── CommentCache (1:1, TTL metadata)
```

Key constraints and why they exist:

- `@@unique([platform, externalId])` on `PlatformAccount` — one row per platform identity;
  OAuth re-connection **upserts** instead of duplicating.
- `@@unique([platform, externalPostId])` on `PublishedPost` — a given platform post is
  registered once.
- `@@unique([publishedPostId, externalCommentId])` on `Comment` — makes syncing an
  **idempotent upsert**; re-fetching the same page never creates duplicates.
- `parentCommentId` self-relation — replies are modeled as comments, enabling threading and
  a cheap `replyCount` without a separate table.

---

## API design

Base URL: `http://localhost:3000/api/v1`

| Method | Path | Description | Success |
|--------|------|-------------|---------|
| `POST` | `/posts` | Register a published post and attach it to a `PlatformAccount` | `201` |
| `GET` | `/posts/:postId` | Get a published post summary (no token/account secrets) | `200` |
| `GET` | `/posts/:postId/comments` | List top-level comments for a post | `200` |
| `POST` | `/posts/:postId/comments/:commentId/replies` | Reply to a comment | `201` |
| `GET` | `/auth/:platform/connect` | Start OAuth for a platform (e.g. `youtube`) → 302 redirect | `302` |
| `GET` | `/auth/:platform/callback` | OAuth callback; stores encrypted tokens | `200` |

`:postId` and `:commentId` are **internal UUIDs** (validated by `ParseUUIDPipe`).
`:platform` is a case-insensitive `SocialPlatform` value (validated by `ParsePlatformPipe`).

### `GET /posts/:postId/comments`

Query parameters (`ListCommentsQueryDto`):

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `refresh` | boolean | `false` | Bypass cache and force a fresh platform fetch |
| `limit` | integer 1–100 | `50` | Max top-level comments returned |
| `cursor` | string | — | Opaque pagination cursor forwarded to the platform |

Response (`CommentsListResponseDto`):

```json
{
  "data": [
    {
      "id": "uuid",
      "externalCommentId": "youtube-comment-1",
      "authorName": "Alice Johnson",
      "authorExternalId": "youtube-user-alice",
      "content": "Great video!",
      "platformCreatedAt": "2026-07-10T10:00:00.000Z",
      "isReply": false,
      "replyCount": 1
    }
  ],
  "meta": {
    "postId": "uuid",
    "platform": "YOUTUBE",
    "cached": false,
    "cachedAt": "2026-07-13T00:00:00.000Z",
    "nextCursor": "Cg0Q..."
  }
}
```

### `POST /posts/:postId/comments/:commentId/replies`

Body (`CreateCommentReplyDto`):

```json
{ "content": "Thanks for watching!" }
```

Returns the persisted reply as a `CommentResponseDto` (`201 Created`).

### `POST /posts`

Body (`CreatePublishedPostDto`):

```json
{
  "platformAccountId": "uuid-of-connected-account",
  "externalPostId": "dQw4w9WgXcQ",
  "publishedAt": "2026-07-01T12:00:00.000Z"
}
```

`platform` is derived from the referenced account — the client never sends it.

### Error contract

| Status | When |
|--------|------|
| `400` | DTO validation fails, unknown fields, bad OAuth state, missing code/state |
| `404` | Post or comment not found |
| `422` | Platform not supported / doesn't support comments, or duplicate published post |
| `401` | Platform rejected the access token (`PlatformAuthException`) |
| `502` | Upstream platform/network failure (`PlatformApiException`) — this API is a gateway |

---

## Architecture & relevant code

### Module layout

```
src/
├── main.ts                       # global /api/v1 prefix + strict ValidationPipe
├── app.module.ts                 # wiring + env validation
├── prisma/                       # PrismaModule / PrismaService
├── common/
│   ├── crypto/                   # TokenCryptoService (AES-256-GCM + HMAC state)
│   ├── config/                   # env.validation.ts, per-platform cache TTL
│   └── exceptions/               # PlatformApiException (502), PlatformAuthException (401)
├── platforms/
│   ├── interfaces/               # ICommentPlatformAdapter
│   ├── factory/                  # PlatformAdapterFactory (Map<SocialPlatform, adapter>)
│   ├── http/                     # PlatformHttpClient (retry, backoff, error mapping)
│   ├── adapters/                 # youtube (live) + instagram/twitter/facebook/linkedin (stub)
│   └── types/                    # PlatformComment
├── posts/                        # PostsService (public API) + internal repository
├── comments/
│   ├── comments.controller.ts    # REST endpoints
│   ├── comments.service.ts       # orchestration (no direct Prisma)
│   ├── comment-cache.service.ts  # TTL + validity
│   ├── repositories/             # comment + cache persistence
│   ├── mappers/                  # entity → DTO
│   └── dto/                      # request/response contracts
└── auth/
    ├── auth.controller.ts        # /auth/:platform/connect | /callback
    ├── auth.service.ts           # platform-agnostic OAuth flow + signed state
    ├── interfaces/               # IOAuthProvider
    ├── factory/                  # OAuthProviderFactory
    ├── providers/                # YoutubeOAuthProvider
    ├── google-oauth.client.ts    # YouTube/Google HTTP detail
    ├── platform-token.service.ts # decrypt + refresh access tokens
    └── repositories/             # PlatformAccountRepository
```

### The two extension points

**1. Comment platform adapter.** Every platform integration implements one interface, and a
factory resolves the concrete adapter by `SocialPlatform`.

```ts
// src/platforms/interfaces/comment-platform-adapter.interface.ts
export interface ICommentPlatformAdapter {
  readonly platform: SocialPlatform;
  supportsComments(): boolean;
  fetchComments(
    externalPostId: string,
    accessToken: string,
    options?: FetchCommentsOptions,
  ): Promise<FetchCommentsResult>;
  postReply(
    externalCommentId: string,
    content: string,
    accessToken: string,
  ): Promise<PlatformComment>;
}
```

```ts
// src/platforms/types/platform-comment.types.ts — the normalized shape every adapter emits
export interface PlatformComment {
  externalCommentId: string;
  parentExternalId?: string;
  authorName: string;
  authorExternalId?: string;
  content: string;
  createdAt: Date;
  isReply: boolean;
}
```

```ts
// src/platforms/factory/platform-adapter.factory.ts
getAdapter(platform: SocialPlatform): ICommentPlatformAdapter {
  const adapter = this.adapters.get(platform);
  if (!adapter) {
    throw new UnprocessableEntityException(`Platform ${platform} is not supported`);
  }
  return adapter;
}
```

**2. OAuth provider.** The auth flow is platform-agnostic; a mirror-image factory resolves a
provider that knows how to talk to a specific platform's OAuth endpoints.

```ts
// src/auth/interfaces/oauth-provider.interface.ts
export interface IOAuthProvider {
  readonly platform: SocialPlatform;
  buildAuthorizeUrl(state: string): string;
  exchangeCode(code: string): Promise<OAuthTokens>;
  refreshAccessToken(refreshToken: string): Promise<OAuthTokens>;
  fetchAccountIdentity(accessToken: string): Promise<OAuthAccountIdentity>;
}
```

Adding a new live platform therefore means: implement `ICommentPlatformAdapter` (and, if it
needs OAuth, `IOAuthProvider`), register it in the relevant factory `Map`. **No changes to
`CommentsService`, the controllers, the REST contract, or the database schema.**

### Orchestration — `CommentsService`

The service coordinates cache, adapter, token, and repository. It never calls Prisma or axios
directly.

```ts
// src/comments/comments.service.ts (fetch path, condensed)
async getComments(postId: string, query: ListCommentsQueryDto) {
  const post = await this.postsService.getByIdWithAccountOrThrow(postId);
  const adapter = this.adapterFactory.getAdapter(post.platform);

  if (!adapter.supportsComments()) {
    throw new UnprocessableEntityException(
      `Platform ${post.platform} does not support comments`,
    );
  }

  const useCache = !query.refresh && this.commentCacheService.isValid(post);

  if (!useCache) {
    const accessToken = await this.platformTokenService.getValidAccessToken(
      post.platformAccount,
    );
    const result = await adapter.fetchComments(post.externalPostId, accessToken, {
      limit: query.limit,
      cursor: query.cursor,
    });
    await this.commentRepository.upsertFromPlatform(post.id, result.comments);
    await this.commentCacheService.touch(post.id, post.platform);
  }

  const comments = await this.commentRepository.findTopLevelByPostId(
    post.id,
    query.limit ?? 50,
  );
  return { data: comments.map(toCommentDto), meta: { /* ... */ } };
}
```

Reply path is **write-through**: post to the platform first, and only persist locally after
the platform confirms — so the local store never claims a reply that didn't actually land.

```ts
const platformReply = await adapter.postReply(parent.externalCommentId, dto.content, accessToken);
const reply = await this.commentRepository.createReply(post.id, parent.id, platformReply);
return toCommentDto(reply);
```

### Live YouTube adapter

`YoutubeCommentAdapter` calls the YouTube Data API v3 via `PlatformHttpClient` and maps the
response into the normalized `PlatformComment`. It runs in stub mode automatically when no
Google credentials are configured, so the same code path is testable offline.

```ts
// src/platforms/adapters/youtube-comment.adapter.ts (mode switch)
private isLiveMode(): boolean {
  const mode = this.config.get<string>('YOUTUBE_ADAPTER_MODE');
  if (mode === 'stub') return false;
  if (mode === 'live') return true;
  return Boolean(this.config.get<string>('GOOGLE_CLIENT_ID')); // live iff credentials present
}
```

### Cross-cutting HTTP handling — `PlatformHttpClient`

A single client centralizes retries with exponential backoff, `429` handling, transport-error
wrapping, and status→exception mapping so no adapter leaks raw axios errors:

```ts
// src/platforms/http/platform-http.client.ts (mapping, condensed)
if (response.status === 401 || response.status === 403) {
  throw new PlatformAuthException(platform, 'Access token is invalid or expired. Reconnect the platform account.');
}
if (response.status === 429 && attempt < retries) { /* backoff + retry */ }
// non-2xx → PlatformApiException (502)
```

### Token security

- `TokenCryptoService` encrypts access/refresh tokens with **AES-256-GCM** (stored with an
  `enc:v1:` prefix) and produces/validates **HMAC-signed** OAuth state with a constant-time
  comparison.
- `AuthService` embeds `{ platform, nonce, expiry }` in the signed state and rejects
  callbacks whose state is missing, tampered, expired, or minted for a different platform.
- `PlatformTokenService` decrypts the stored token and, when it is near expiry, refreshes it
  through the platform's OAuth provider and persists the new (encrypted) token.

---

## Major design decisions

**Adapter + Factory (Strategy) for platforms.** The requirement is explicitly multi-platform
and "expected to support more in the future." A per-platform adapter behind a stable interface
keeps platform quirks isolated and makes new platforms an additive change. The comment domain
depends on the interface, never on a concrete platform.

**Symmetric abstraction for OAuth.** Authentication differs per platform just as much as
comment APIs do. Rather than hard-coding Google into the auth service, OAuth uses the same
interface+factory shape (`IOAuthProvider` / `OAuthProviderFactory`), with Google/YouTube HTTP
detail confined to `GoogleOAuthClient` inside `YoutubeOAuthProvider`. The flow, controller, and
token refresh are platform-agnostic.

**Normalized DTO across platforms.** Each platform returns a different comment shape. Adapters
map into a single `PlatformComment` internally and the API returns a single `CommentResponseDto`,
so clients integrate once regardless of platform.

**Hybrid sync-on-read with a local cache.** Comments are cached in PostgreSQL with a
per-platform TTL and re-fetched on demand (or via `?refresh=true`). This bounds calls to
rate-limited platform APIs, gives fast reads, and keeps a queryable local copy. The
`@@unique(publishedPostId, externalCommentId)` constraint makes syncing an idempotent upsert.
`CommentCache.lastSyncedAt` is already present so a background sync job can be added later
without a schema change.

**Write-through replies.** A reply is sent to the platform first and persisted only on success.
This avoids a local record for a reply the platform rejected, at the cost of a slightly slower
write — the right trade-off for correctness.

**Internal UUIDs as public identifiers.** Routes use `PublishedPost.id`, not
`platform + externalPostId`. One stable identifier per resource in our system; the platform is
resolved from the record.

**Thin controllers, orchestration in services, data access in repositories.** Controllers only
validate and delegate; `CommentsService` orchestrates; repositories own Prisma. This keeps the
core logic unit-testable with mocks and unchanged as platforms move from stub to live.

**Gateway-style error semantics.** Because this API fronts external platforms, upstream failures
surface as `502`, auth failures as `401`, and unsupported-platform/duplicate cases as `422`,
via dedicated exception types — so callers can distinguish "our bug" from "their outage."

**Fail-fast configuration.** `validateEnv` runs in `ConfigModule.forRoot` and rejects an
inconsistent environment (e.g. live YouTube requested without client id/secret, or a malformed
encryption key) at boot instead of on the first request.

**Encryption at rest for tokens.** OAuth tokens are secrets; they are AES-256-GCM encrypted
before storage and decrypted only when a platform call needs them.

---

## Assumptions

The brief intentionally leaves details open. The following were assumed and are safe to revisit:

- **Comment retrieval returns top-level comments only.** The list endpoint returns comments
  where `parentCommentId IS NULL`; each carries a `replyCount`. Nested replies are stored and
  threadable but not embedded in the list payload (avoids unbounded response sizes). A dedicated
  "replies of a comment" endpoint can be added without schema changes.
- **Platform scope is per-post.** Publishing the same content to three platforms produces three
  `PublishedPost` rows. There is no cross-platform "campaign" entity; a comment inherits its
  platform from its post.
- **Clients address posts by internal UUID.** They obtain it from `POST /posts` (or `GET /posts/:id`).
- **No end-user auth/authorization guards yet.** Endpoints are open on the local network. The
  layering is designed so guards can be added at the controller boundary without touching
  `CommentsService`.
- **`externalPostId` must be the real platform id for live calls.** For YouTube that's the
  `videoId`. Seed data uses fake ids that only work in stub mode.
- **YouTube is the reference live platform;** the other four are stub adapters that return
  deterministic mock comments and echo replies, so the multi-platform contract is demonstrable
  without every credential.
- **Pagination cursor is opaque** and forwarded to the platform (YouTube's `pageToken`).
- **A single OAuth-connected account per platform identity** (`@@unique[platform, externalId]`);
  reconnecting upserts.

---

## Run & test locally with stubs

No platform credentials needed. Stub adapters return deterministic mock comments.

**Prerequisites:** Node.js, Docker (for PostgreSQL).

```bash
# 1. Install
npm install

# 2. Environment — the defaults in .env.example run everything in stub mode
cp .env.example .env
# Ensure YOUTUBE_ADAPTER_MODE=stub and leave GOOGLE_CLIENT_ID empty for pure stub mode.

# 3. Start PostgreSQL
docker compose up -d

# 4. Apply schema
npx prisma migrate dev

# 5. Seed a PlatformAccount + PublishedPost + comments (prints a Published post ID)
npm run prisma:seed

# 6. Run the API
npm run start:dev
```

Copy the **Published post ID** printed by the seed, then:

```bash
# List comments (served from the seeded rows / stub adapter)
curl "http://localhost:3000/api/v1/posts/<POST_ID>/comments"

# Force a fresh fetch from the stub adapter (re-syncs mock data)
curl "http://localhost:3000/api/v1/posts/<POST_ID>/comments?refresh=true&limit=10"

# Reply to one of the returned comments (use its "id" UUID)
curl -X POST "http://localhost:3000/api/v1/posts/<POST_ID>/comments/<COMMENT_ID>/replies" \
  -H "Content-Type: application/json" \
  -d '{"content":"Thanks for the feedback!"}'
```

To try another platform in stub mode, create an account row for it (e.g. `INSTAGRAM`) and a
post referencing it, then hit the same endpoints — the factory selects that platform's stub
adapter automatically.

---

## Run & test locally with a real YouTube connection

This performs a live Google OAuth flow and calls the YouTube Data API v3.

### 1. Create Google OAuth credentials

1. In the [Google Cloud Console](https://console.cloud.google.com/), create/select a project.
2. **APIs & Services → Library →** enable **YouTube Data API v3**.
3. **APIs & Services → OAuth consent screen:**
   - User type **External**, publishing status **Testing**.
   - Add the Google account you'll test with under **Test users**.
   - Add the scope `https://www.googleapis.com/auth/youtube.force-ssl`.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application:**
   - Authorized redirect URI: `http://localhost:3000/api/v1/auth/youtube/callback`
   - Copy the **Client ID** and **Client secret**.

### 2. Configure the environment

```bash
# Generate a 32-byte token encryption key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set in `.env`:

```dotenv
GOOGLE_CLIENT_ID=<your client id>
GOOGLE_CLIENT_SECRET=<your client secret>
OAUTH_CALLBACK_BASE_URL=http://localhost:3000
TOKEN_ENCRYPTION_KEY=<generated 64-hex-char key>
YOUTUBE_ADAPTER_MODE=live
```

Bring up the database and app (`docker compose up -d`, `npx prisma migrate dev`,
`npm run start:dev`). `validateEnv` will refuse to boot if any live setting is missing/invalid.

### 3. Connect the YouTube account

Open in a browser:

```
http://localhost:3000/api/v1/auth/youtube/connect
```

Approve consent. The callback stores the (encrypted) tokens and returns:

```json
{
  "message": "YOUTUBE account connected successfully",
  "data": { "accountId": "uuid", "displayName": "Your Channel", "externalId": "UC..." }
}
```

Save the `accountId`.

### 4. Register a real video and read/reply to its comments

```bash
# Register one of your uploaded videos (externalPostId = its YouTube videoId)
curl -X POST "http://localhost:3000/api/v1/posts" \
  -H "Content-Type: application/json" \
  -d '{"platformAccountId":"<accountId>","externalPostId":"<youtubeVideoId>"}'
# → returns { "data": { "id": "<POST_ID>", ... } }

# Fetch real comments from YouTube (cached afterwards per TTL)
curl "http://localhost:3000/api/v1/posts/<POST_ID>/comments?refresh=true"

# Reply to a real comment — appears on YouTube (requires youtube.force-ssl scope)
curl -X POST "http://localhost:3000/api/v1/posts/<POST_ID>/comments/<COMMENT_ID>/replies" \
  -H "Content-Type: application/json" \
  -d '{"content":"Thanks for watching!"}'
```

Access tokens are refreshed automatically when near expiry using the stored refresh token.

---

## Configuration reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `YOUTUBE_ADAPTER_MODE` | no | `stub` or `live`. Defaults to `live` when `GOOGLE_CLIENT_ID` is set, else `stub` |
| `GOOGLE_CLIENT_ID` | live only | Google OAuth client id |
| `GOOGLE_CLIENT_SECRET` | live only | Google OAuth client secret |
| `OAUTH_CALLBACK_BASE_URL` | live only | Base URL for the OAuth callback (default `http://localhost:3000`) |
| `TOKEN_ENCRYPTION_KEY` | live only | 32-byte key (64 hex chars or base64) for AES-256-GCM |
| `COMMENTS_CACHE_TTL_MS` | no | Global cache TTL in ms (default `300000` = 5 min) |
| `COMMENTS_CACHE_TTL_MS_{PLATFORM}` | no | Per-platform TTL override, e.g. `COMMENTS_CACHE_TTL_MS_TWITTER=60000` |

Cache TTL resolution order: `COMMENTS_CACHE_TTL_MS_{PLATFORM}` → `COMMENTS_CACHE_TTL_MS` →
`300000`.

---

## Automated tests

```bash
npm run test       # unit tests (Prisma & adapters mocked — no database required)
npm run test:e2e   # e2e HTTP tests (mocked persistence)
npm run build      # type-check / compile
npm run lint       # eslint + prettier
```

Unit and e2e tests do not require a running database. Only the manual flows above need Docker
PostgreSQL, `prisma migrate`, and `prisma:seed`.

---

## How AI tools were used

This project was built with the assistance of an AI coding agent (Cursor). I used it to:

- Scaffold repetitive boilerplate (DTOs, repositories, module wiring, unit tests).
- Draft the platform **adapter** and **OAuth provider** abstractions, then review the branch
  against best practices (error handling, token security, token refresh, config validation).
- Generate this documentation.

All architecture, design trade-offs, and the final structure were directed and reviewed by me;
generated code was read, adjusted, built, linted, and tested before inclusion.
