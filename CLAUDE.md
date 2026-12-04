# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

Monorepo with three independent Node projects, no workspace tooling — each has its own `package.json` and `node_modules`. Run commands from the package directory, not the root.

- `apps/hunapuka` — private inventory React app (CRA + React 19). Hosted at `hunapuka-34ce6` Firebase Hosting target.
- `apps/storageloot` — public marketplace React app (CRA + React 19 + React Router). Hosted at `storageloot-shop` Firebase Hosting target.
- `apps/buymywedding` — standalone Vite + React 19 + TS app with its **own** Firebase project (`buymywedding-21`), its own `firebase.json`, rules, and TypeScript Cloud Functions. Vendored into the monorepo but deploys independently — see "buymywedding (separate Firebase project)" below.
- `functions/` — Firebase Cloud Functions for `hunapuka-34ce6` (Node 22, plain CommonJS — **no build step**). Entry point is `functions/index.js`, which re-exports handlers from `functions/src/*.js`.
- `services/mcp` — TypeScript MCP server (Express + `@modelcontextprotocol/sdk`), deployed to Cloud Run via the provided `Dockerfile`.

Firebase project `hunapuka-34ce6` backs hunapuka, storageloot, buymynursery, the shared `functions/`, Firestore, Storage, and Auth. `apps/buymywedding` is the exception — it has its own Firebase project and config.

## Common commands

React apps (`apps/hunapuka`, `apps/storageloot`, `apps/buymynursery`):
```
npm start          # dev server
npm run build      # production build → build/
npm test           # react-scripts test (Jest, watch mode)
npm test -- --watchAll=false --testPathPattern=Foo  # run a single test
```

`apps/buymywedding` (Vite, not CRA):
```
npm run dev        # vite dev server
npm run build      # tsc -b && vite build → dist/
npm run lint       # eslint .
npm run preview    # vite preview
```

MCP service (`services/mcp`):
```
npm run dev        # tsx watch, hot reload
npm run build      # tsc → dist/
npm run typecheck  # tsc --noEmit
npm start          # node dist/index.js (production)
```

Deploys (from repo root):
```
firebase deploy --only hosting:hunapuka
firebase deploy --only hosting:storageloot
firebase deploy --only functions
firebase deploy --only firestore:rules,firestore:indexes,storage
```

The MCP server is **not** deployed by the Firebase CLI — build the Docker image and push to Cloud Run separately.

### buymywedding (separate Firebase project)

`apps/buymywedding` ships to its own Firebase project `buymywedding-21` (aliased as `buymywedding` in root `.firebaserc`). Its `firebase.json`, `firestore.rules`, `storage.rules`, and `functions/` are colocated inside the app dir. Deploys must be run from there so relative paths resolve correctly:

```
cd apps/buymywedding
firebase use buymywedding        # one-time: select the alias
npm run build                    # build vite app → dist/
firebase deploy                  # hosting + functions + rules to buymywedding-21
```

Do **not** add buymywedding's functions or rules to the root `firebase.json` — keeping its config self-contained is what allows it to target a different Firebase project from the same monorepo.

## Architecture

### Private-to-public pipeline
1. **Capture in Hunapuka.** Items are stored under `users/{uid}/items/{itemId}`; photos live in the user's own Google Drive (not Firebase Storage), accessed via a short-lived Google OAuth token stored client-side in `googleToken.js`.
2. **Promote to StorageLoot.** `ImportFromHunaPuka` triggers the `exportListing` Cloud Function, which copies Drive photos into Firebase Storage and writes a public doc to the top-level `listings` collection (`sellerId == uid`).
3. **Automate via MCP.** The MCP server exposes marketplace tools to AI agents, authenticating them against user Firebase UIDs and user-scoped eBay tokens.

Firestore rules (`firestore.rules`) are the contract between the layers: items and integrations are per-user and private; `listings` and `groups` are world-readable but write-gated to their `sellerId`/`ownerId`. StorageLoot `conversations` (and their `messages`) are readable only by their two `participants`, and `listings/{id}/marketplaces/{platform}` only by the listing's seller (see "StorageLoot messages" below). StorageLoot guests (custom-token sign-ins) may use conversations and nothing else. `mcp_clients`, `auth_sessions`, `mcp_refresh_tokens`, and `integration_tokens` are closed to all client access — only server-side admin SDK may read/write them.

### Hunapuka photo naming (Cloud Vision)
New photo items in Hunapuka can be named from the photo. The app shrinks the photo to about 1000px and sends it to the `suggestItemName` callable (`functions/src/suggestItemName.js`), which calls Google Cloud Vision (labels, web best guess, text) as the function's own service account (no API key; the Vision API must be enabled on `hunapuka-34ce6`). `visionSuggest.js` turns the answer into name, notes and tags, and is unit-tested. Usage is counted per month in `vision_usage/{YYYY-MM}` (and `/users/{uid}`), closed to clients by the rules' default deny, and refused past `MONTHLY_PHOTO_LIMIT` so it stays within Vision's free 1,000 photos a month. People turn it off with the Suggest Names switch in the add sheet (`hp-auto-name` in localStorage).

### Hunapuka profile
Settings → Profile lets people change their name and picture (`apps/hunapuka/src/profileApi.js`, `ProfileGroup.js`). Both live on the Firebase Auth profile: Google fills them in when the account is made, and after that the app owns them. A rename also rewrites `ownerName` on the person's `share_index` entries, so people they share with see it. Pictures are cropped to a 256px square JPEG and uploaded to Firebase Storage at `avatars/{uid}/{timestamp}.jpg` (`storage.rules`: owner-only writes, images under 1 MB); the previous upload is deleted. Remove Picture goes back to the Google picture from `providerData`. This is the one Hunapuka image kept in Firebase Storage; item photos stay in Drive.

### Hunapuka Pro and the landing page
Signed-out visitors to `hunapuka.com` see `LandingPage.js` (partner brands keep the short `LoginScreen` card). It sells Pro at `PRO_PRICE` (`apps/hunapuka/src/proApi.js`, $2.99 a month) and tells people to sign up free and upgrade from Settings. There is no payment yet: Settings → Pro → Upgrade to Pro only asks people to email `PRO_CONTACT_EMAIL` (hunapuka@xentranet.com), and upgrades are handled by hand.

### Hunapuka privacy policy and account deletion
`/privacy` (`PrivacyPage.js`, a standalone page in `index.js` like the agent pages) is the policy given to the app stores and Google's OAuth consent screen. Keep it in step with what the app stores and who sees it, and bump `EFFECTIVE` when it changes. Google's app verification and Play read it without running JavaScript, so `npm run build` also runs `scripts/prerender-pages.js`, which writes the home page (`build/index.html`), `/privacy`, `/terms` (`TermsPage.js`, the Terms of Service with the acceptable-use and NCII rules) and `/delete-account` as full HTML, and keeps the plain shell as `build/app.html`, which `firebase.json` serves for every other address. The prerendered home page sits in a `.hp-static` wrapper that the head script in `public/index.html` hides (`hp-no-static`) except for signed-out visitors on hunapuka.com (AuthContext keeps `hunapuka.signedIn` in localStorage for it); while sign-in state loads, `App.js` keeps showing it (`staticHome.js`) instead of a spinner. The policy must cover what Google verification checks: the Google data accessed (sign-in profile, `drive.file`) and why, sharing, protection, retention and deletion, Limited Use, and that Google data never trains generalized AI/ML models. Settings → Delete Account (`DeleteAccountGroup.js`, `accountApi.js`) has the person type DELETE and calls the `deleteHunapukaAccount` callable (`functions/src/deleteAccount.js`, unit-tested with a fake Firestore). It deletes items, the share list and its `share_index` entries, `avatars/{uid}/`, hunapuka.com Poppy records, and photo-naming counts. It then deletes the Firebase Auth user, unless the same sign-in still has StorageLoot or nursery data (listings, groups, conversations, a linked eBay account), in which case the sign-in and that data stay and the person is told. Drive photos are never touched. Anything new that HunaPuka stores per person must be added to that function and to the policy. `/delete-account` also has Ask Us to Delete It: anyone, signed in or not, sends an address and a note to the `requestAccountDeletion` callable (`functions/src/deletionRequests.js`), which stores `account_deletion_requests/{email}` (marked `verified` only when sent signed in to that same verified address) and limits each network address to `PER_IP_PER_HOUR` (`account_deletion_ip`, swept by `poppyCleanup`). It answers the same whether or not an account exists. Moderators see the requests in Operations → Account Deletion (`DeletionRequests.js`) with the matching Firebase Auth account, email unconfirmed requesters before acting, and Delete Account runs `deleteAccountData` for that account (`resolveDeletionRequest`); moderator accounts cannot be deleted this way. There is no email notification: moderators check the tab.

### Hunapuka sharing: blocking, reports, and moderation
Anyone can type anyone's address into Share My Inventory, so Shared with Me can fill with inventories nobody asked for. Each one has a flag button (`BlockShareSheet.js`) that calls the `blockSharedInventory` callable (`functions/src/moderation.js`): it writes `share_blocks/{recipientEmail}/blocked/{ownerUid}` and removes the recipient's `share_index` entry, and with a report also files `abuse_reports/{reporterUid}_{ownerUid}`. Only an inventory actually shared with the caller can be reported. Moderators are hard-coded in `MODERATORS` in both `moderation.js` (enforced) and `apps/hunapuka/src/moderationApi.js` (only shows the Operations tab): tomasboman@gmail.com and moderator@hunapuka.com, matched against a verified email. The Operations section (`OperationsSection.js`, the Operations tab) lists reports through `listAbuseReports` with the reported inventory's first item names, and `moderateAbuseReport` blocks (writes `sharing_blocks/{ownerUid}`, saving and removing every recipient's index entry), unblocks (puts back the saved entries still on the owner's list, minus recipients who blocked them), or dismisses. `firestore.rules` enforce both kinds of block in `sharedWith()` and on `share_index` writes; all three collections are written only by functions, and an owner may read only their own `sharing_blocks` entry (the app then says sharing is suspended). Account deletion removes reports the person filed and their own blocks; reports about them and `sharing_blocks` stay as moderation records (the privacy policy says so). Rules tests for this are in `functions/rules/firestore-rules.js`.

### Hunapuka offline and the Android app
The inventory works offline on the web and in the Android app. Firestore keeps a copy on the device (`persistentLocalCache` in `firebase.js`), and `App.js` follows items live with `watchItems`. Item writes in `api.js` are sent, not awaited (`send()`): Firestore applies them on the device at once and uploads them when there is a connection. Their promises settle only when the server has them, so never await a write in the UI. Refused writes go to `onWriteError`. Photos are kept in IndexedDB first (`photoOutbox.js`), and an item refers to one as `local:<id>`. `photoSync.js` uploads them to Drive when online with a Google token, swaps in the Drive address, runs Drive deletions queued offline, and names offline photos with Cloud Vision once uploaded. `DriveImage` shows `local:` photos from the device. Banners in `App.js` say when the app is offline, syncing, or waiting for Drive.

The Android app (`apps/hunapuka/android`, package `com.xentranet.hunapuka`) is this app in a Capacitor 8 shell (`capacitor.config.json`). `npm run android:sync` builds the web app and copies it in. `npm run android:apk` also builds `android/app/build/outputs/apk/debug/app-debug.apk`. It needs JDK 21 and the Android SDK (`android/local.properties`, gitignored). Google does not allow its sign-in page inside a web view, so in the app (`native.js`, `isNativeApp()`) sign-in and Drive tokens come from Android's Google account sheet through `@capacitor-firebase/authentication` (`skipNativeAuth`), then `signInWithCredential`. That needs `android/app/google-services.json` from the Firebase Android app and the signing key's SHA-1/SHA-256 registered on it. The debug key is registered; a release/Play upload key must be added before publishing (`firebase apps:android:sha:create`). Agent (Poppy) endpoints only answer hunapuka.com, so Settings in the app points to the website for connected agents. The app also hides Settings → Pro, because Play requires its own billing for subscriptions sold in apps.

Google Play: `apps/hunapuka/store/play-listing.md` has the listing text, Data safety answers and release steps. `scripts/make-app-assets.js` draws the icon and splash sources (`assets/`, then `npx capacitor-assets generate --android`) and the Play graphics (`store/`). Release builds (`npm run android:bundle`, an .aab) are signed with the upload key named in `android/keystore.properties`, which is gitignored and filled in by the owner; never read or commit it. Raise `versionCode` for every upload. Every key that signs the app (debug, upload, and Play's app signing key) must be registered on the Firebase Android app, or Google sign-in fails. `/delete-account` (`DeleteAccountPage.js`) is the account deletion page Play links to.

### Hunapuka brands (one app, several looks)
`apps/hunapuka/src/brands.js` picks a brand from the address the app is opened on: `hunapuka.com` (HunaPuka), `uhaul.hunapuka.com` and `extraspace.hunapuka.com` (partner brands: approved colours, approximated until the brand guidelines arrive; names and icons are still neutral stand-ins), and `publicstorage.hunapuka.com` (a slot with stand-in name, icon and colour). Every brand shares the same sign-in, Firestore data, Drive folder and backend; only the name, icons (`public/brands/<id>/`), install manifest, accent colour (`--hp-brand-light/dark` → `--hp-tint`) and wording change. `?brand=<id>` previews a brand on localhost and the `hunapuka-34ce6` Firebase addresses only. Each brand domain signs in on itself (`firebase.js` sets `authDomain` to the page's host for brand hosts), so a new domain needs: connecting to the `hunapuka` Hosting site, Firebase Auth's authorized domains, and both `https://<host>/__/auth/handler` (computers, popup) and `https://<host>/auth/google` (phones) on the Google OAuth client's redirect URIs. Phones do not use Firebase's signInWithRedirect: its state lives in one tab's sessionStorage and Android's installed app finishes sign-in in another tab ("missing initial state"). `googleRedirect.js` sends the page to Google itself, keeps state in localStorage, and signs in to Firebase with `signInWithCredential`. Use a company's name, logo or colours only with its written permission. The agent (Poppy) endpoints stay on `hunapuka.com`.

### MCP server: personas + OIDC
`services/mcp` is multi-tenant by **hostname**. Each request's `Host` header is resolved by `personaMiddleware` (`src/util/persona.ts`) into one of the personas in `src/personas.ts`:

| Persona   | Host                         | Scopes                                       | Tools |
|-----------|------------------------------|----------------------------------------------|-------|
| `seller`  | `mcp.storageloot.shop`       | `market:read`, `market:search`               | ping, list eBay items, list StorageLoot items |
| `finance` | `mcp-finance.storageloot.shop` | `finance:read` + eBay `sell.account`, `sell.finances` | finance ping, finance transaction summary |
| `manager` | `mcp-admin.storageloot.shop`   | `identity:read`                              | list identities |

To add a tool: write a `register*` function under `src/tools/`, then include it in the right persona's `toolRegistrations` array. Each persona mints its own JWTs (distinct `issuer`) and advertises its own `requiredEbayScopes` in the OIDC authorize flow. The authorize endpoint redirects to `https://storageloot.shop/authorize` (the StorageLoot app) carrying `mcp_host` so the UI can route the user to the right consent screen.

OIDC flow (Authorization Code + PKCE, S256 only):
- `/authorize` — proxied to the StorageLoot app for user consent.
- `/register` — dynamic client registration, stored in `mcp_clients`.
- `/token` — exchanges code/refresh for access + refresh JWTs. Access tokens are short-lived; refresh tokens are stored hashed in `mcp_refresh_tokens`.
- `/.well-known/openid-configuration` and `/.well-known/jwks.json` — per-persona discovery + public keys.
- `/sse` + `/messages` — MCP transport, gated by `requireAuth`.

The **browser-side** half of the OIDC dance lives in `apps/storageloot` (`AgentAuthorizePage`); the bridging function `mintAuthorizationCode` in `functions/` is what actually writes the signed `auth_sessions` doc that `/token` later consumes.

### Secrets
Both `functions/src/secrets.js` and `services/mcp/src/secrets.ts` use the explicit `@google-cloud/secret-manager` client (not `firebase-functions` `defineSecret`) so the same code runs in Cloud Run and Cloud Functions. Secrets are cached in-process per `name@version`. Keep this pattern — do not introduce `defineSecret`.

Notable secrets: `EBAY_CLIENT_SECRET`, `MCP_JWT_PRIVATE_JWK`. The MCP server falls back to inline env vars (`EBAY_CLIENT_SECRET`, `MCP_JWT_PRIVATE_JWK`) for local dev; in production it reads from Secret Manager using the project resolved from `GCP_PROJECT`/`GOOGLE_CLOUD_PROJECT`.

### StorageLoot messages and marketplaces
- A buyer, signed in with Google or as a guest (below), can ask about a listing, make an offer, or ask the seller to list it on eBay or Craigslist, from the listing page (`ContactSeller`). Each becomes a message in `conversations/{listingId}_{buyerUid}`, one two-way thread per buyer per listing. The buyer creates the conversation and its first message in one batch. Sellers and buyers see their threads at `/messages` (Selling / Buying tabs, unread counts) and reply at `/messages/:id`. Only the seller can accept or decline an offer, once.
- Client code is `apps/storageloot/src/messagesApi.js`. Agents write the same documents through `poppyStorageloot` with the admin SDK, which bypasses the rules, so `functions/src/messages.js` (`validateMessage`) repeats the rules' field checks. Keep the two in step. Agent messages carry `via: "agent"` and `agentClientId`, which clients cannot set.
- Marketplace placeholders: `listings/{id}/marketplaces/{platform}` for `ebay`, `nextdoor`, `facebook`, `craigslist` track where the seller has listed an item (status, link). Assisted listing flows do not exist yet; the seller's "Sell on more marketplaces" panel says so. The `onListingRequest` function counts buyer requests on the placeholder (`requestCount`), which clients may not write.
- Guests write to sellers without signing in. Two kinds, both able to take part in conversations and nothing else:
  - **Browser guest** (`sla_` + random id). The first "Send to seller" from someone signed out calls `POST /api/guest/session` on `poppyStorageloot`. That creates `storageloot_accounts/{id}` and a session in `storageloot_guest_sessions` (by token hash, a year, renewed on each visit), and sets the token as part `a` of the `__session` cookie (`join.js` keeps `j`/`w`/`a` together). The response is a Firebase custom token (claim `sl_guest`), so the app keeps writing through Firestore under the rules. The app signs guests in with in-memory persistence, so the cookie is the only credential; a readable `sl_guest=1` marker cookie tells the app to resume on load (`apps/storageloot/src/guestApi.js`, `useAuth` exposes `user` (Google), `guest`, and `me`). `POST /api/guest/sign-out` ends it for good. Only the site's origin may call these (`STORAGELOOT.GUEST.ORIGINS`), and one IP may start `NEW_PER_IP_PER_HOUR` guests (`storageloot_guest_ip`).
  - **Agent guest** (`slg_` + a hash of the agent's client_id and the Session's `sub`). The message and conversation endpoints, called with a verified Session from an approved agent and no Authorization header, act for it; its first message to a seller creates the account. Its allowance is counted on the account.
  - Conversations a guest starts carry `buyerGuest: true` (the rules require it exactly for custom-token sign-ins), and sellers see a Guest badge.
  - Keeping guests out: the rules use `member()` (signed in and not `sign_in_provider == 'custom'`) everywhere outside conversations, `storage.rules` does the same for uploads, and the callables call `refuseGuests` (`functions/src/guest.js`). Nothing else in the project may use custom tokens, or this check breaks.
  - Minting custom tokens needs the functions' service account to hold Service Account Token Creator on itself.
- Rules tests: `npm run test:rules` in `functions/` (Firestore emulator, needs Java). To try the app locally against emulators: `firebase emulators:start --only auth,firestore,functions --project demo-storageloot` from the root, then `REACT_APP_USE_EMULATORS=true REACT_APP_FIREBASE_PROJECT_ID=demo-storageloot npm start` in `apps/storageloot`.

### eBay integration
- `services/mcp/src/ebay/` — app-token + user-token flows, Browse API, Trading API (XML via `fast-xml-parser`), and userLink lookups.
- `functions/src/ebayTokens.js` + `linkEbayAccount.js` + `unlinkEbayAccount.js` — user OAuth token storage under `users/{uid}/integration_tokens/ebay` (server-write only per rules).
- `EBAY_ENV=sandbox` switches both the OAuth and API base URLs in `services/mcp/src/config.ts`.

### CIMD (Client-Initiated Marketplace Delegation)
Clients whose IDs begin with the CIMD prefix (`src/cimd.ts` / `functions/src/cimd.js`) represent pre-registered agent identities. The `/token` endpoint resolves these via `fetchCimd` instead of looking them up in `mcp_clients`. Agent identities are seeded by `functions/scripts/seed-identity-pool.js` and `seed-owner-agents.js`.

### Poppy (Personal Agent Protocol) on hunapuka.com
`hunapuka.com` lets a person's AI agent sign in and read or update their inventory through the Personal Agent Protocol, version 1.0 (spec: https://personalagentprotocol.org/docs/spec, source: https://github.com/personal-agent-protocol/personal-agent-protocol).

- Version 0.4 is still served for agents that have not moved to 1.0: `poppy.json` links to a 0.4 document at `/api/poppy/0.4.json` in `supported_versions`, and the API accepts `Poppy-Version` 0.4 or any 1.x. To stop serving 0.4, delete its entry from `OLDER_VERSIONS` in `functions/src/poppy/config.js`.
- The `poppy` Cloud Function (`functions/src/poppy.js`, logic in `functions/src/poppy/`) serves `/.well-known/poppy.json`, the OAuth metadata, `/oauth/token`, `/oauth/revoke`, and the inventory API under `/api/v1`. Three independent scopes: `inventory:read` (list and search), `inventory:write` (add, edit, move), and `inventory:delete` (one item at a time, never a non-empty container). Hosting rewrites in `firebase.json` route those paths on the `hunapuka` target to it.
- `hunapuka.com` is its own OAuth issuer. Google is only how the person signs in on the consent page (`AgentAuthorizePage`, served by the app at `/oauth/authorize`). Google cannot be the issuer: the protocol requires the issuer's metadata to list `https://hunapuka.com` and to accept agent-published client IDs.
- Agents are identified by a client metadata URL and sign with their own keys; there is no client registration. These identity checks always run and are logged (`poppy agent identity check failed`), but `ENFORCE_AGENT_IDENTITY` in `functions/src/poppy/config.js` is currently `false`, so an agent that fails them is served as "unverified" (warned about on the consent page). Set it to `true` once real agents identify themselves properly. Codes, refresh grants, and access tokens are stored by hash in `poppy_codes`, `poppy_grants`, and `poppy_access_tokens` (closed to clients). The `jti` of every accepted client assertion and Session JWT is recorded in `poppy_used_jtis`, shared by both sites' functions and all their instances, so a replayed JWT is refused wherever it lands. `poppyCleanup` runs hourly and deletes expired records until none are left. Every API request with a verified `Poppy-Session` header logs `poppy agent identity check passed` with the agent's Session ID (`sid`), its ID for the person (`user`), the `grant_id`, and the `request`; the grant keeps the latest as `last_session_id` / `last_session_user` / `last_session_at`.
- Approved agents are listed by client_id in `APPROVED_CLIENTS` in `functions/src/poppy/config.js` (currently Muse, `https://muse.ai/poppy/agent.json`). An approved agent always has to prove it is that agent, even while `ENFORCE_AGENT_IDENTITY` is `false`: its metadata at the consent page, a client assertion at `/oauth/device`, `/oauth/token` and `/oauth/revoke`, and a verified `Poppy-Session` header at the API, so a copied refresh or access token is useless without its keys. Client metadata is only fetched for agents that are not shut out. `APPROVED_CLIENTS_ONLY` is `true`, so every agent that is not on the list is refused at the consent page, the device endpoint, the token endpoint, and the API. To let another agent in, add its client_id to the list and redeploy the `poppy` function; set the flag to `false` to open the site to any agent again.
- Two ways to sign in, both ending in the same tokens. Direct Sign-In redirects the person to `/oauth/authorize`. Device Sign-In (RFC 8628, spec 4.3) is for agents that cannot take a redirect: the agent posts to `/oauth/device`, shows the person `https://hunapuka.com/device` and a short code, and polls `/oauth/token` while they sign in and approve on that page (`AgentDevicePage`). The person must be signed in before a code is looked up, and wrong codes are counted per account. Pending requests live in `poppy_device_codes` and the counts in `poppy_device_attempts` (closed to clients); the limits are the `DEVICE_*` constants in `config.js`. To stop offering it, remove the device grant and `device_authorization_endpoint` from `authorizationServerMetadata` in `documents.js`.
- Web browsing (spec section 6): `poppy.json` lists `web.browser_session_endpoint` (`/poppy/browser-session`). An agent's browser joins its Session there with a one-time code the agent authorizes at `/poppy/browser-session/authorize`, with an access token carrying `poppy:browser-sign-in`, or signed out with a verified `Poppy-Session` header alone (the pages then name the scopes a sign-in needs), and is then shown read-only, server-rendered inventory pages under `/browse` (`functions/src/poppy/web.js`). Those pages need `inventory:read` and have no way to change anything; the React app at `/` is not part of this and still signs people in with Google. Firebase Hosting forwards only a cookie named `__session` to functions, so that one cookie carries both the join secret and the web session, and cannot use the `__Host-` prefix. Join codes and web sessions live in `poppy_browser_codes` and `poppy_web_sessions` (closed to clients).
- storageloot.shop is served by the `poppyStorageloot` function (`functions/src/poppy/storageloot.js`, documents in `storagelootDocuments.js`; Hosting rewrites on the `storageloot` target). It is its own issuer (`https://storageloot.shop`) with its own sign-in: the same code as hunapuka.com (`functions/src/poppy/auth.js`, which `handler.js` also uses), with codes, grants, and tokens in `storageloot_poppy_*` collections and `sl`-prefixed tokens. Scopes are `messages:read`, `messages:send`, and `poppy:browser-sign-in` (`STORAGELOOT.SCOPES` in `config.js`). The consent page is `/oauth/authorize` and Device Sign-In `/device` in the storageloot app (the older `/authorize` route is the MCP consent page). The API under `/api/v1`: `GET /listings` and `/listings/{id}` with a verified Session header only; `GET /conversations`, `/conversations/{id}` (`messages:read`); `POST /listings/{id}/messages` (inquiry, offer, listing_request) and `POST /conversations/{id}/messages` (reply) with `messages:send`, limited to `AGENT_MESSAGES_PER_HOUR` per grant. With no Authorization header, the conversation and message endpoints act for the agent's guest account instead (see "StorageLoot messages" above). Agents cannot accept or decline offers. Connected agents are listed on `/messages`. For browsing, an agent joins its browser either anonymously, authorizing the code with a verified `Poppy-Session` header (aud/htu `https://storageloot.shop`) and no access token, or with an access token carrying `poppy:browser-sign-in`; it must be on `APPROVED_CLIENTS` regardless of `ENFORCE_AGENT_IDENTITY`. The browser then sees read-only pages of active listings under `/browse`. The join code is shared with hunapuka.com (`functions/src/poppy/join.js`), but codes and web sessions live in `storageloot_poppy_browser_codes` / `storageloot_poppy_web_sessions`, so they never cross sites.
- The API returns item names, descriptions, and structure only. `shapeItems` in `handler.js` builds the response field by field, so photos stay private unless added there on purpose.
- Tests: `npm test` in `functions/` runs the whole flow for both sites against a fake agent with no network. `apps/hunapuka` has component tests for the `/device` page (`npm test -- --watchAll=false`).

## Conventions worth knowing

- Functions code is **plain CommonJS** — no TypeScript, no bundler. Use `require`/`module.exports` and keep `index.js` as the single export surface.
- React apps are CRA with React 19. Firestore client SDK v12. No shared UI library between the two apps — duplication is intentional.
- Firestore indexes live in `firestore.indexes.json`; add composite indexes there when a query fails with a console link.
- `.local-jwk.json` (gitignored) is the local dev keypair for the MCP server. Generate with `services/mcp/scripts/generate-keypair.ts`.
- Smoke/probe scripts in `services/mcp/scripts/` are meant to be run with `tsx` against a real deployment — read the top of each file for required env vars before running.
v vars before running.
