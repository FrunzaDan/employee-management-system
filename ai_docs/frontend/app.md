# Frontend app

Read when: adding a page, route, service or form, or changing sign-in, data loading or SSR.
Last verified: 2026-12-26, ecd599bd

The Angular 22 app under `src/UI/`: zoneless, standalone components, signals, SSR. Naming, feedback and styles: [ui-conventions](ui-conventions.md). Charts: [charts](charts.md).

## Where things go

- `src/environments/environment.ts` — `apiUrl` (`https://localhost:7146`) plus the email, phone number and username regexes.
- `src/app/app.config.ts`, `app.routes.ts`, `app.ts` (the shell).
- `src/app/services/`: one service per API area, the auth pieces, and the shared helpers. `src/app/components/`: one folder per page or widget;
  `organization/` holds the admin and details pages for offices, departments and cost centers.
- `src/app/interfaces/`: mirrors of the API's JSON, written by hand. `GenericResponse<T>` is the API's `ResponseModel<T>`.
- `src/app/utils/random-employee.ts`: the About page's test data.

## Config

- **Zoneless:** there's no `zone.js` and no zoneless provider; zoneless change detection is the Angular default.
- `app.config.ts` sets up:
  - `provideBrowserGlobalErrorListeners()`;
  - the router, with component input binding, in-memory scrolling (scroll to top, anchors), `canceledNavigationResolution: 'computed'` and view transitions (initial one skipped);
  - `AppTitleStrategy` as the `TitleStrategy`;
  - hydration with event replay and no incremental hydration;
  - `provideHttpClient(withFetch(), withInterceptors([apiLoggerInterceptor, authTokenInterceptor, authErrorInterceptor]))`.
- **Render modes** (`app.routes.server.ts`): `/login` is prerendered; every other route renders only in the browser (`RenderMode.Client`). Keep guarded routes that way: the session is in `sessionStorage`, which the server can't read, so `authGuard` there always redirects to `/login`, and that page clears the session. `app.routes.server.spec.ts` checks it. Unknown addresses show the app's not-found page with status 200.
- Every route is lazy (`loadComponent`) and has a `title`. `AppTitleStrategy` appends " · Employee Management System".

## Auth

- **Login:** `POST /access-token`. The token goes into `sessionStorage`, and the app navigates to `/employees`.
- **Adding the token:** `authTokenInterceptor` adds the bearer token only to requests whose URL starts with `apiUrl`.
- **Route guard:** `authGuard` calls `GET /verify-token` before every protected route. Only a `401`, or having no token, clears the session and goes to `/login?sessionExpired=true`. Any other failure (network, `5xx`) says nothing about the token, so the page opens and shows its own load error.
- **Mid-page 401s:** `authErrorInterceptor` handles a `401` from any other call the same way. The guard and the interceptor are kept separate on purpose.
- **Logout:** clears the session explicitly before navigating.

## Routes

| Route | Component |
|---|---|
| `/login` | `user-login` |
| `/employees` (`/` redirects here) | `home` → `employee-list` |
| `/employees/:employeeId` | `employee-details` (record, job info, salary history, audit trail — latest 10, then "…" to show the rest) |
| `/create-employee`, `/employees/update/:employeeId` | `create-employee`, `update-employee` |
| `/offices`, `/departments`, `/cost-centers` | admin pages: a table with one inline add/edit form and "Quickly view employees", which expands the shared `employee-list` filtered to that row |
| `/offices/:officeId`, `/departments/:departmentId`, `/cost-centers/:costCenterId` | details page with a full employees table |
| `/audit-log` | `global-audit-log` |
| `/charts` | `charts` |
| `/about` | `about` (API-logging toggle, test-employee generator) |
| `**` | `page-not-found` |

- Route params bind to signal inputs (`employeeId = input<string>()`).

## Data loading

- **Every read is a resource:** `httpResource` in services, and `rxResource` where a page combines several Observables. `subscribe()` is only for one-off actions such as create, update, delete and export.
- **`EmployeeService`:**
  - **List:** `loadEmployees(params)` sets a params signal, and `employeesResource` refetches on each change. A newer request cancels the older one.
  - **While loading:** a `linkedSignal` keeps the last page on screen during a load and after a failed one.
  - **One employee:** `getEmployee(id)` returns an Observable. `employee-details` and `update-employee` each key an `rxResource` on the route id; the details page reloads it after a deactivate, a reactivate or a new salary entry.
  - **After a change:** an update, status change or delete is written straight into the loaded list, with no refetch.
- **Office, department and cost-center services:**
  - the list is an `httpResource`, reloaded after each mutation;
  - `getEmployees(id)` and `fetchX()` are one-off Observables;
  - the details pages use two `rxResource`s keyed on the route id.
- **Retries:** deactivate and reactivate retry only on status 0 or ≥500, with backoff. After a reactivate, the list re-reads that row from the server, because the restored status may be Test rather than Active.
- **Employee list:**
  - search (debounced 300 ms), sort and paging all happen on the server;
  - page size is 50;
  - bulk actions deactivate the active employees and delete the rest, one call each;
  - reused, filtered, on the org admin and details pages through the `officeId`, `departmentId` and `costCenterId` inputs (plus `emptyMessage`). It lists `EmployeeService` in its own `providers`, so every list has its own page state.
- **CSV export:** uses the list's current search and sort, requests a `blob` and downloads it client-side.
- **Health banner:** `HealthService` polls `/health` every 15 s, in the browser only. `App` shows an "API is not running" card when it fails.

## Test-employee generator

- The About page creates 50 employees with random job info. For each one it takes the returned `employeeId` and silently adds a salary history of 2–6 entries (`randomSalaryHistory`): a starting salary of 3,000–9,000 RON on the hire date, then raises of 3–15% on random dates up to today, so all of them have taken effect. A failed salary entry is ignored.

## Forms (Signal Forms)

- `form()`, `[formField]` and `[formRoot]` with `submission: { action, onInvalid }`. There's no `FormGroup` or `ngModel`.
- `employee-form-fields/employee-form.ts` holds the model, the schema and the mappers.
- The "Job information" card (hire date, office, department, cost center) is required. `EmployeeFormFieldsComponent` loads its selects.
- `update-employee`'s model is a `linkedSignal` from the employee its `rxResource` loads.
- **Unsaved changes:** `unsavedChangesGuard` plus `beforeunload`. "Dirty" means the values differ from the baseline.

## Gotchas

- The app is zoneless, so any state the template reads must be a signal.
- `linkedSignal` is lazy: it only remembers a page that something has read.
- `value()` throws while a resource is in error. Guard reads with `hasValue()`.
- A route rendered on the server would call the API through Node's `fetch`, which has its own TLS trust. None does now. See [build-and-run](../workflows/build-and-run.md).
