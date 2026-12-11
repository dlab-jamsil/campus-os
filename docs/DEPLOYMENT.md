# Frontend deployment

The deployment topology is a Cloudflare Pages-hosted Vite SPA with a separately deployed Cloud Run
API. The browser calls same-origin `/api` paths. The Pages Function under `functions/api` forwards
those requests to Cloud Run, while `public/_redirects` handles direct SPA navigation.

The repository can be public. Keep deployment hostnames, cloud project IDs, egress IPs, account IDs
and secrets in Pages/Cloud Run settings, never in Git; documents use placeholders such as
`<GCP_PROJECT_ID>` and `https://<backend>.run.app`. Cloudflare's GitHub App must be limited to this
repository, and development deployments must be protected with Cloudflare Access before their URL
is shared.

## Prerequisites

### Legacy public curriculum links (#527)

Deploy this transition only after #497's published curriculum page is deployed.
The official URL is `/public/campuses/{id}/curriculum`; new parent links must use
the public address copied from the administrator curriculum screen.

Set `VITE_PUBLIC_CURRICULUM_CAMPUS_ID` in the Pages **build environment** to the
confirmed campus ID for each environment, then rebuild and deploy. This is public
configuration, not a secret or a Pages Function runtime binding. Do not infer a
production ID from test fixtures. Only positive safe integer IDs are accepted.

`/curriculum-guide`, `/curriculum-guide/` and `/curriculum-guide/index.html` use
the SPA fallback and replace the browser location with the official URL when the
setting is valid; legacy query parameters and fragments are discarded. Without
a valid setting, they show only “커리큘럼 안내 주소가 바뀌었습니다. 학원에서 받은 새 링크로 접속해 주세요.”
without authentication or API calls. The old static data and assets are removed.
Verify both the old and official URLs after deployment; the destination must show
the intended campus publication. To disable redirection, clear the setting and
rebuild; the notice remains available at previously shared URLs.

### API prerequisites

- A public HTTPS Cloud Run service URL such as `https://<backend>.run.app`
- A development or production database with completed Flyway migrations
- Runtime secrets stored outside both Git repositories
- `DEV_BOOTSTRAP_ENABLED=false` outside an isolated local backend
- A successful backend health check at `/api/actuator/health`
- API contract test fixtures scrubbed of real student, guardian, schedule, attendance and feedback data

Do not include `/api`, credentials, query parameters, a fragment or any trailing path in the Cloud
Run origin. The origin is configuration rather than a client secret, but it remains a server-side
Pages Function variable and must not use a `VITE_` prefix.

## Cloudflare Pages project

Create a Pages project with **Connect to Git** and authorize the `Cloudflare Workers and Pages`
GitHub App for this repository only. Public, private and organization-owned GitHub repositories are
supported.

Use these build settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | React (Vite) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | `24` from `.node-version` |

Add this runtime variable to both Preview and Production:

```text
CLOUD_RUN_API_ORIGIN=https://<backend>.run.app
```

Brand values are Pages **build** variables (`VITE_BRAND_*`, listed in the README's 브랜드 설정
section). They are public once built, but they identify the academy, so keep them in the Pages
project settings rather than in the repository, issues or pull requests. Upload academy-owned images
to the storage behind `VITE_BRAND_ASSET_BASE_URL` before deploying. Without these variables the
build renders the neutral `예시 학원` brand.

Do not set `VITE_API_BASE_URL` in Pages. The frontend's default same-origin `/api` base is the
intended deployed path. Environment variable changes require a new deployment.

Use separate Cloud Run services and databases for Preview and Production whenever Production holds
real campus data. A shared Preview must never gain broader access to the Production dataset.

`public/_headers` applies security headers to static responses and prevents `index.html` from being
cached across deployments. `/assets/*` responses must revalidate (`no-cache`): an old chunk URL can
fall back to HTML after deployment, so a path-only rule must not cache every asset response as
immutable. Cloudflare Pages still manages its built-in edge cache. Pages Functions
do not use `_headers`; the API proxy independently forces `Cache-Control: no-store`.

An already-open tab can still reference a previous build's lazy page chunks. If a page fails to
load, the application keeps its shell available and offers a user-triggered reload of the current
URL, or navigation home. It never reloads automatically; the reload action uses the existing
unsaved-change guard. Reloading the document also resets the browser's failed module map. Repeated
page-load failures never trigger an automatic reload loop; successful recovery still requires a
working connection and available assets. This change cannot retrofit a tab running an older build
without the boundary; those tabs need one manual refresh after deployment.

## Access protection

Pages Preview URLs are public by default. Before sharing a deployment:

1. Open the Pages project and enable the preview access policy under **Settings > General**.
2. Allow only the Cloudflare account members or explicitly approved identities that need access.
3. Create a separate Cloudflare Access application for the production `<project>.pages.dev` hostname or
   custom domain; the preview toggle alone does not protect those hostnames.
4. Verify an unauthenticated private window is denied and an approved account can sign in.

Access protects the frontend entry point, not the Cloud Run origin. Every backend business endpoint
must still authenticate the LMS Bearer token and enforce campus, role, capability and object scope.

## Cloud Run proxy boundary

`functions/api/[[path]].js` accepts only `/api` routes and preserves method, query, body,
`Authorization` and `x-request-id`. It removes browser Origin, forwarding headers and cookies before
calling Cloud Run. In particular, a Cloudflare Access cookie is never forwarded to the backend.

The tutoring WebSocket path is the narrow exception: the proxy preserves `Upgrade`, `Origin` and
`Sec-WebSocket-Protocol`, then returns the upstream upgrade response without reconstructing it. The
one-time tutoring ticket travels only in the subprotocol and must never be added to a URL, query,
cookie or application log.

The proxy does not cache authenticated API responses and is not an authorization boundary. Pages
Function requests consume the account's Workers quota.

`functions/collector/kcf` is a separate, read-only relay for the 한국코드페어 collector when the
official site blocks Google Cloud egress. It accepts only `GET` requests for `robots.txt`, notice
pages 1–3, and numeric notice detail IDs on `kcf.or.kr`; arbitrary hosts and paths are impossible.
The relay cancels upstream reads above 1,000,000 bytes. It preserves the allowed text/HTML MIME
type and original bytes for the collector. Browsers receive a sandboxed attachment. Responses are
cached for five minutes. The relay neither forwards credentials nor exposes CORS headers. Cloud Run enables this fallback through the server-side
`CONTEST_KCF_RELAY_ORIGIN` setting.

For emergency direct browser-to-Cloud-Run testing only, set `VITE_API_BASE_URL` to the complete
`https://...run.app/api` URL in a temporary local build. That path requires the backend CORS origin
allowlist and `Access-Control-Expose-Headers: x-request-id`; it is not the normal deployed setup.

### Trusted client IP for parent entry limits

The proxy always removes incoming `X-Campus-Client-IP` and `X-Campus-Proxy-Secret` headers.
When the server-side Pages secret `CAMPUS_PROXY_SHARED_SECRET` and Cloudflare's
`cf-connecting-ip` are both present, it sets those two headers to the Cloudflare address and
the shared secret respectively. It does not use incoming XFF or client-supplied Campus headers
as a fallback. With no secret (including an empty value), or no Cloudflare address, neither
Campus header is sent and the previous backend address resolution remains in effect.

To enable this after approval for deployment:

1. Generate a high-entropy secret using the team's secret manager; never put its value in Git,
   a `VITE_` variable, command-line arguments, logs, screenshots or a response.
2. In the Pages project, open **Settings > Variables and Secrets**, choose the intended
   Preview or Production environment, and add `CAMPUS_PROXY_SHARED_SECRET` as a **Secret**
   (encrypted), not a public build variable.
3. Configure the corresponding Cloud Run service's `PARENT_PROXY_SHARED_SECRET` through
   its secret manager binding with the same value. Use separate secrets for separate environments.
4. Deploy new revisions so each runtime receives its binding. Verify parent entry limits with
   controlled clients using different addresses without logging the headers or secret.

The paired backend change must validate the secret before trusting `X-Campus-Client-IP` and
fall back to its existing address resolver when the secret/header is missing or does not match.
Under that contract, FE or BE can be deployed first: older FE sends neither header, and older BE
ignores the new headers. During a partial rollout or mismatched configuration, protection stays
on the previous resolver, so parents can still share the Cloudflare egress rate limit; per-client
separation is effective only after both revisions and matching secrets are active. Prefer deploying
the backend verifier first, then enabling the Pages secret. Removing the Pages secret and redeploying
restores the previous behavior. This does not replace backend authorization or make direct Cloud Run
requests with client-supplied headers trustworthy.

Backend contract: [issue #383](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues/383)
and [PR #389](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/pull/389).

## Release order

1. Scrub real personal data from every frontend fixture and verify the production bundle.
2. Deploy the database and run Flyway migrations.
3. Deploy Cloud Run and verify `/api/actuator/health`.
4. Set `CLOUD_RUN_API_ORIGIN` in both Pages environments.
5. Configure Access for Preview, `<project>.pages.dev` and any custom domain before sharing URLs.
6. Deploy a non-`main` branch and verify reload on `/schedule`, `/students` and `/settings`.
7. Run `FRONTEND_URL=https://<protected-preview-host> npm run smoke:live-auth` with an approved
   smoke account and an authenticated Access session where applicable.
8. Verify administrator, instructor and student scopes plus logout and refresh rotation.
9. Merge the verified branch into `main` for the Pages Production deployment.

Never run the local `demo` password or development bootstrap against a shared database. Use
dedicated smoke accounts with the minimum required scope and rotate or remove them after validation.

## Rollback

### 오래 열린 탭의 화면 로드 실패 (#419)

페이지와 최초 앱 청크의 로드 오류는 내부 파일명이나 오류 스택 대신 새로고침 안내를
표시한다. 자동 새로고침은 하지 않으며 기존 미저장 변경 확인 후에만 사용자가 새로고침한다.
같은 탭·경로에서 10분 안에 재시도한 실패는 지속 실패 안내로 바뀐다. sessionStorage를
사용할 수 없는 환경에서도 자동 재시도는 없고 새로고침 버튼은 동작한다.

`functions/assets/[[path]].js`는 `/assets/*` 응답의 HTML fallback을 404·no-store로 바꾼다.
정상 파일의 본문과 MIME은 보존하고 no-cache를 적용한다. `_headers`의 기본 no-cache는
`index.html`뿐 아니라 `/lessons` 같은 SPA 진입 주소도 재검증하도록 한다.
Pages Functions가 포함된 배포를 사용하고 생성된 `_routes.json`에서 `/assets/*`가
제외되지 않았는지 확인한다. `ASSETS.fetch`에도 redirect 규칙이 적용되므로 HTML 응답
검사를 제거하지 않는다 ([Cloudflare API reference](https://developers.cloudflare.com/pages/functions/api-reference/)).

배포 후 현재 JS 주소는 200·JavaScript, 이전 해시 또는 임의의 없는 `/assets/*.js`는
GET/HEAD 모두 404·no-store인지 확인한다. `/index.html`과 `/lessons`는 no-cache인지,
오래 열린 탭의 교안·진단 테스트에서 안내와 수동 복구가 되는지도 확인한다.
과거 200·immutable HTML이 CDN에 남아 있다면 해당 URL의 캐시를 제거하고 새 브라우저
요청으로 재확인한다. 이미 브라우저가 장기 캐시한 응답은 서버 설정만으로 회수할 수 없다.
지속 실패 시 새 배포의 파일 누락·네트워크·캐시 규칙을 확인하고 필요하면 아래 절차로
마지막 정상 배포로 되돌린다. 로컬 mock 검증은 이 운영 확인을 대체하지 않는다.

Use **Deployments > Rollback to this deployment** for the last known-good Pages production build,
and restore the previous Cloud Run revision. A Pages rollback does not roll back the API or database.
Database schema rollback follows the backend Flyway operations guide; do not reverse a production
migration by editing migration history manually.

### Lesson attachment downloads

The authenticated `GET /api/v1/lesson-attachment-files/{id}/content` path relays storage bytes through
Pages. The initial backend request uses manual redirects; only a 302 from this exact authorized route
can trigger a second GET to an HTTPS Cloudflare R2 account host or `storage.googleapis.com`.
The storage request carries no Authorization, cookies, or request correlation headers and rejects further
redirects. Both local streamed responses and storage responses remain `no-store`. Other API redirects
are unchanged. This allows Markdown ZIP downloads without making the bucket public or widening its
browser CORS upload policy. Direct cross-origin development against Cloud Run is not covered by this
Pages relay; use the deployed same-origin route for storage integration checks.
