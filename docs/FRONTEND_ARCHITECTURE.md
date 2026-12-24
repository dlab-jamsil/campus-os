# Frontend architecture

## Dependency direction

```text
app → pages → features → entities → shared
```

- `app`: application shell, navigation and cross-page state orchestration.
- `pages`: menu or route-level screens. Pages compose features and do not contain reusable business flows.
- `features`: user actions and business workflows such as tablet check-in, makeup scheduling and feedback writing.
- `entities`: domain models and stable domain configuration.
- `shared`: domain-agnostic UI, types and pure utilities.
- A feature must not import another feature. Shared domain data moves to `entities`.
- Pages may import multiple features; features must never import pages.
- Do not add barrel `index.ts` files until the migration is complete; direct imports make cycles visible.
- A page or feature module should stay below 350 lines and 30,000 characters. Split panels and modals before exceeding either limit.

## File naming

- Menu or route-level UI: `src/pages/<name>/*Page.tsx`
- Dialogs: `*Modal.tsx`
- Reusable feature sections: `*Panel.tsx`
- Domain types: `models.ts`
- Stable configuration: `config.ts`
- Pure calculations: `*-selectors.ts` or a file under `lib/`
- API response examples belong under `tests/api/fixtures`; production modules must not import demo record fixtures.

## State ownership

- Prototype domain data is composed by `app/state/useLmsData.ts` and owned by domain hooks under `app/state/use*State.ts`; pages receive only the records and typed mutations they need.
- Every domain boundary exposes queries as `{ data, isLoading, error }` and mutations as async commands with `{ execute, isPending, error }`. Pages must not receive React state setters.
- Success feedback for a mutation is emitted only after its async command resolves. A page that owns the success message must `await` the command before closing drafts or showing that message.
- `App` owns session, navigation and cross-page orchestration, not domain record initialization.
- Modal-only drafts stay inside the modal.
- One-time student account passwords are the exception: the account state owns them only in app memory so route unmounts cannot discard a successful response before the operator closes the global modal.
- Domain mutations are passed as typed callbacks and persist through a domain repository.
- Permissions are checked in navigation, page rendering, data filtering and mutation handlers.
- Product records come from server repositories. Missing API access must produce an empty or error state, never a fixture fallback or local-only successful mutation.

## Backend integration

- The authoritative backend is developed separately in [dlab-jamsil-campus_backend](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend).
- The domain hooks under `app/state` are the frontend data boundary. Repository transport stays out of pages and features; `useLmsData.ts` remains composition-only.
- Attendance, feedback, schedule, student and permission mutations are authorized and persisted by the backend before the UI reports success.
- Keep backend URLs and credentials in environment configuration; never commit secrets or hardcode deployment hosts in components.

### HTTP transport contract

- The domain-agnostic client lives in `shared/api`. Pages and features must not call `fetch` directly.
- Domain repositories may use `shared/api/api-config.ts`; the shared layer must not contain domain endpoint paths.
- `VITE_API_BASE_URL` configures the backend origin/base path. It is public build-time configuration, never a secret.
- Requests accept an optional caller `AbortSignal` and have a default 10-second timeout.
- Login and refresh allow 45 seconds for the first response from a sleeping API instance. Login shows a waiting notice after 8 seconds, preserves inputs on failure, and retries only when the user submits again.
- Successful responses are JSON or no-content (`204`/`205`). Unsupported successful content types are rejected as invalid responses.
- Every request carries `x-request-id`. Prefer the server response header when available and retain it on normalized errors for support and logs.
- A cross-origin backend must expose `x-request-id` through CORS (`Access-Control-Expose-Headers`).
- Transport errors use `ApiError`: `unauthorized`, `forbidden`, `validation`, `server`, `http`, `invalid-response`, `network`, `timeout`, or `aborted`.
- The backend returns access and refresh tokens in JSON. Protected requests send the access token as `Authorization: Bearer <token>`; refresh and logout send the refresh token in their JSON request body.
- The API does not use cookie authentication, so the shared client must not enable cross-origin cookies with a global `credentials: "include"`. The session layer in #6 owns token storage, bearer injection and refresh rotation.
- Domain DTO validation belongs to later repository work, not the shared transport.
- Student directory/detail repositories preserve every server stable ID and server pagination. They do not rebuild instructor or guardian scope from display names. Profile and guardian-relation replacements are separate commands.
- Instructor capability replacement applies no optimistic toggle. The command applies the DB-authoritative PUT response to the target row, then re-reads the instructor list. A failed list refresh preserves the saved response so the next whole-set replacement cannot start from stale capabilities.

### DTO and domain mapping

- Backend OpenAPI is consumed under `entities/<domain>/api`; wire DTOs do not become screen models.
- Runtime parsers reject missing fields, unsafe numeric IDs, unknown enums and invalid ISO values.
- Mappers convert stable numeric IDs to domain ID strings and keep mutation keys independent from names.
- Wire enum to domain value and Korean label conversion stays in each domain mapper.
- Reviewed backend response snapshots and mapper contract tests live under `tests/api`.
- Pagination, error envelopes and the OpenAPI change review workflow are documented in
  [`API_CONTRACTS.md`](API_CONTRACTS.md).

## Session and routing

- Authentication produces a server-backed `AuthenticatedAccount` context rather than only a role string.
- Access tokens stay in memory. Rotating refresh tokens use `sessionStorage` so reload restoration works without leaving a long-lived session on shared academy devices.
- Session refresh and current-account revalidation are each single-flight and generation-bound. A protected request retries once after refresh and a second `401` expires the session. A `403` keeps the session, revalidates `/accounts/me` once, updates capability-driven navigation/requesters, and still rejects the original request without retrying it.
- A login token with `passwordChangeRequired` enters a separate session phase before operational requesters are created. Only current-account lookup, password change and logout remain reachable. Password change success invalidates the local token generation and requires a fresh login; a forbidden refresh during this phase also clears the unusable refresh token.
- Window focus or visible-state return triggers a throttled current-account revalidation so newly granted capabilities appear without a new login. A logout or newer login invalidates an older in-flight revalidation before it can publish account state.
- Login, refresh and logout advance a session generation. Results from an older generation are discarded so an in-flight request cannot resurrect or overwrite a newer session.
- `STAFF` starts with dashboard-only navigation and gains operational pages only from server capabilities.
- Capability checks guard both route visibility and mutation/data props. Until the schedule API supplies account-scoped classes, a real instructor receives a safe empty class state; fixture rosters are limited to the administrator's development-only role preview.
- Teacher and student scope comes from that user context; components must not hardcode the active account.
- Page URLs are defined once in `app/navigation.tsx` and navigation uses React Router.
- `/kiosk` is a separate application route with its own authenticated shell. It restores the same short-lived session but does not mount the staff navigation or broad LMS data composition, and leaving kiosk mode logs the shared device out.
- `/connect/python-practice` is a separate route for the Python practice sign-in ([backend contract](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/main/docs/PYTHON_PRACTICE_INTEGRATION_API.md)). It validates the query before login, shows the login form (and the temporary-password change form) on the same URL, then `entities/integration` reads the integration setting, issues a one-time authorization and calls `location.replace` only for an HTTPS redirect on the configured origin. Issuance is single-flight; denials (role, campus, temporary password, disabled, rate limit, invalid request) are shown without retry loops. The return path follows the backend `PythonPracticeReturnPath` rules on both the raw and once-decoded value, so a rejected query makes no network request. A request generation guards the config read, issuance and lock release so a back-forward cache return or unmount cannot issue a stale code. The app-wide `no-referrer` policy keeps the query out of Referer headers, and the page never renders or reports `state` or `code_challenge`.
- Every new page must support direct URLs, browser back/forward and role-based redirect behavior.
- Client guards improve UX only. A future API must repeat authentication, campus scope and permission checks server-side.
- Student account administration is a separate account-domain state boundary. It consumes server pagination and optimistic `version`, and never rebuilds account/student identity from names or the student-directory fixture. Temporary-password command results stay in modal-local memory and are discarded on close.

## Regression tests

- Browser-level flows live under `tests/e2e` and use Playwright.
- Transport contract tests live under `tests/api` and use the separate Playwright API config without starting the app server.
- Any change to login, navigation, schedule, attendance, feedback or permissions must add or update a user-visible flow test.
- Prefer roles, labels and accessible names over CSS selectors in tests.
- `npm run verify` is the required local gate and includes the Chromium flow suite.

## CSS ownership

Feature and page styles use a colocated `*.module.css` file. A component imports only the
module it owns; a page must not depend on another page's stylesheet. Keep each module below
350 lines and split it at component boundaries before it grows past that limit.

Global styles enter through `src/styles/index.css` in this order:

```text
tokens → base → shared components → shared compositions → utilities
```

The global layer is reserved for tokens, resets and genuinely shared UI contracts. App shell,
status badges and information tiles own CSS Modules. `styles/components` contains primitives used
across domains; `styles/compositions` contains a documented DOM contract shared by sibling editors
or previews. Catch-all and late override files are forbidden. Responsive rules stay beside their
owner and are not collected into one global mobile file.

Use module keys for local states (`styles.active`, `styles.selected`) and semantic data
attributes for open-ended domain values. Combine a module class with a global primitive only
at the JSX boundary, for example `className={["section-panel", styles.panel].join(" ")}`.
Avoid `:global` except when a local component must style a documented shared primitive. A new
feature selector cannot be placed in the global layer merely to avoid importing a Module.

New feature styles should use an owning prefix such as `schedule-*`, `attendance-*` or `teacher-dashboard-*`. Do not rename all legacy selectors during component extraction.

The retired `src/styles.css` and `refinement.css`/`compatibility.css` files must not be recreated.
Architecture checks cap CSS Modules at 350 lines and global responsibility files at 400 lines.

## Student lifecycle

`useStudentLifecycleState` owns the selected student’s lifecycle query and commands through
`student-lifecycle-repository`. Successful commands refresh student, attendance, schedule,
feedback and dashboard queries. Dedicated versioned, idempotent commands are separate from
profile editing and directory filters. [Contract and UI evidence](STUDENT_LIFECYCLE_UI.md).

### Student operation summaries

`useStudentOperationState`, composed by `useLmsData`, queries the current directory page
with repeated `studentIds` and the selected profile with `studentId`. The default semester
comes from schedule state. Summary loading, errors and retries do not replace directory
records; an empty response is not converted into zero attendance or feedback counts.
The server owns attendance counts, due feedback counts and calendar semester progress.
The client resolves instructor names from existing instructor/enrollment data and never
calculates attendance percentages or leave-period week projections.

`useReturnAlerts` reads the server's seven-day return window only on authorized operational
home pages. Each alert includes a required student name, so rendering alerts does not fetch
student details or guardian information. Missing or null names are rejected as contract errors.
Lifecycle success invalidates both summaries and return alerts. Authentication expiry keeps
the common session policy (return to login), while other summary errors remain local.

## Objective sets

`useLmsData().objectives` is null for students and signed-out sessions. Staff and instructors
can request sets on demand with `load`, `revisions`, `revision` and `sources`. Scope queries
by `scopeKey` and owner and pass an AbortSignal when switching targets. The server enforces
campus and collection access. Collection edits require materials edit access and course edits
require staff schedule edit access. Administrators can edit both.

`save` replaces the entire list. Keep the loaded version and stable keys, omit keys for new
rows and send an empty list only to remove all items. Each rubric runs from 1 (lowest) to
its own 2–5 level maximum. The server computes levels and sequence. Use `objectives.error`
for field paths and conflict detection. Preserve drafts on conflict and compare against a
fresh load before retrying. The mock in `tests/api/fixtures/objectives.ts` also provides
`installObjectiveMock` for future browser flows.

## Class goal plans

`useLmsData().classGoalPlans` is connected only on the schedule page for administrators and
instructors (not role previews). The schedule panel and session detail show `학기 학습 목표` for
regular classes the user can open (administrators: every class, instructors: their own classes) and
link to the current schedule URL plus `goals=<classId>&semester=<semesterId>`. While the goal view is
open the schedule stays mounted but hidden (session detail dialogs are suspended), so returning
removes only `goals` and `semester` and restores the view, columns, open panel or dialog and focus on
the entry link. Other roles that open the URL return to
the schedule without calling the API. The server repeats the assignment check; its 403 and
out-of-scope 404 render the same no-access state.

`open(target)` clears the previous class result in the same render and loads the plan, candidates
and confirmation history. The editor keeps the draft locally, sends source goals by key only and
custom goals with content, and enables confirmation only after the draft is saved. Conflicts keep
the draft until the user chooses to reload. `tests/api/fixtures/class-goal-plans.ts` provides the
handler for contract tests and `installClassGoalPlanMock` for browser flows.
