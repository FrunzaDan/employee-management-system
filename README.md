# Employee Management System

Employee Management System is a full-stack web app that lets an employer manage employee records, job details and salary history. On top of the employee records it models the organization itself: offices, departments and cost centers, each with its own headcount and payroll totals. The app is made of an Angular UI, an ASP.NET Core Web API and a SQL Server database that is accessed only through stored procedures, behind a JWT-secured login. It's the sibling of the Customer Management System and shares its stack, layering and conventions, so a pattern learned in one carries straight over to the other. Like its sibling, it's a learning project that I keep updating whenever I want to try something new.

---

## Key Features

- **Secure login:** The employer exchanges a username and password for an HMAC-SHA256 JWT that expires after 15 minutes. Passwords are stored as salted PBKDF2 hashes (100k iterations) and compared in constant time, and the login endpoint is rate-limited to 5 attempts per minute per IP.
- **Employee lifecycle:** Employees can be created, viewed, edited, deactivated, reactivated and deleted. An active employee must be deactivated before deletion, so a record can't be removed by accident in one click.
- **Job info and salary history:** Each employee has a hire date, office, department and cost center. Salaries are kept as a dated history rather than a single number, and every salary change is written to the audit log.
- **Org structure:** Offices, departments and cost centers can each be created, edited and deleted. Each one has a list page showing headcount and total gross salary, and a details page listing its employees.
- **Server-side list handling:** Search, sort and pagination run in SQL, so the browser only receives the rows on the current page. Bulk actions deactivate active employees and delete inactive ones from a single selection and confirmation.
- **Audit log, charts and CSV export:** Every change is logged with who made it and when, per employee and globally. A charts page summarizes the workforce using the app's own SVG chart components (no chart library), and the employee list can be exported to CSV with the current filters applied.
- **Test data generator:** The About page adds 50 demo employees, so the lists, org pages and charts have data to show. Test employees skip the deactivate-before-delete rule, so they're easy to clean up.
- **API health banner:** The UI polls the API's `/health` endpoint and shows an "API is not running" message when the backend is down.
- **One-command scripts:** `run.sh` brings up the whole stack: the SQL Server container in Docker, the schema deployment, the API and the Angular dev server. `build.sh` builds every layer (API, database project, UI), `test.sh` checks and tests them, `build-test.sh` does both, as a check before committing, and `publish.sh` makes the release files. None of these starts any services.

---

## Tech Stack

- **Frontend:** Angular 22.3 (standalone components, signals, zoneless), SSR via `@angular/ssr` + Express, Bootstrap 5, TypeScript
- **Backend:** ASP.NET Core Web API on .NET 10 (controllers), layered toward Clean Architecture: Domain ← BusinessLogic ← DataAccess, with WebAPI as the composition root
- **Database / Storage:** SQL Server (Azure SQL Database container in Docker), ADO.NET with stored procedures only (no ORM), SSDT project deployed with `sqlpackage`
- **Tooling & Other:** OpenAPI + Swagger UI, xUnit v3 + Moq (Microsoft Testing Platform), Vitest + jsdom, ESLint (angular-eslint), Prettier, .NET analyzers (latest-recommended) + dotnet format, Postman collection

---

## Prerequisites

Before running this project, ensure you have the following installed:

- .NET 10 SDK (10.0.405 or newer, pinned in `global.json`)
- Node.js `^22.22.3`, `^24.15.0` or `>=26` with npm
- Docker Desktop with 4 GB of memory, or Docker Engine with the Compose plugin on Linux (runs the SQL Server container). On Windows, use WSL2 and run the scripts inside it.
- A trusted ASP.NET Core dev certificate: `run.sh` sets it up the first time, or run `dotnet dev-certs https --trust` once

`sqlpackage` is installed automatically as a global dotnet tool by `run.sh` if it is missing.

---

## Local Setup & Running

### 1. Clone the repository

```bash
git clone https://github.com/FrunzaDan/employee-management-system.git
cd employee-management-system
```

### 2. Configuration

Everything works out of the box for local development. The relevant settings live in `src/API/EmployeeManagementSystemApi/EmployeeManagementSystem.WebAPI/appsettings.json`:

- `ConnectionStrings:Docker` points at the container on `localhost,1433`. On Windows, the API falls back to `ConnectionStrings:LocalSqlServer` (Windows auth) if Docker doesn't answer within 3 seconds.
- `Auth` holds the JWT key, issuer, audience and token lifetime. The key is a placeholder for local use only.
- `Cors:AllowedOrigins` allows the Angular dev server on port 4205.

`run.sh` reads these environment variables if you need to override the defaults: `SQL_SA_PASSWORD` (only takes effect when the database volume is first created), `SQL_PORT`, `SQL_CONTAINER_NAME`, `SQL_IMAGE`, `SQL_DATABASE` and `API_URL`. It passes the resulting connection string to the API, so a changed port or password doesn't need an `appsettings.json` edit. Its logs (API output, `sqlpackage` output) go to `.run/`.

### 3. Installation & Run

```bash
./run.sh
```

This starts Docker if needed, creates or starts the `azure-sql-dev` container, builds and publishes the database schema, starts the API in the background on `https://localhost:7146`, and then runs the Angular dev server in the foreground on `http://localhost:4205` and opens it in your browser. `Ctrl+C` stops the API and Angular; the database container keeps running.

Log in with the seeded test account:

```
Employer ID: TestEmployerID
Password:    Employer123
```

To build and test everything without starting any services:

```bash
./build-test.sh
```

That runs `./build.sh`, which builds the .NET solution with warnings treated as errors, the SQL project, and the UI (`npm ci` and the production build). Then it checks the code with `dotnet format --verify-no-changes`, runs the xUnit tests, and runs the Prettier check, ESLint and the Vitest suite for the UI. Pass `--skip-tests` to skip both test steps, or run `./build.sh` to only build, or `./test.sh` to only check and test.

To make the release files:

```bash
./publish.sh
```

That builds everything (no checks or tests: run `./build-test.sh` first), then puts the API, the database schema (`.dacpac`) and the UI with its SSR server in `output/`, and prints how to start them. It deploys nothing. The settings in `output/api/appsettings.json` are for local development: override the passwords and keys with environment variables such as `ConnectionStrings__Docker`.

---

## Database & Migrations

There are no EF migrations. The schema is an SSDT project in `src/DB/EmployeeManagement`:

- Tables: `Employee`, `EmployeeAddress`, `EmployeeSalary`, `EmployeeAuditLog`, `Employer`, `Office`, `Department` and `CostCenter`.
- All data access goes through stored procedures named `<Entity>_<Verb>`.
- Post-deployment scripts seed the test employer and demo offices, departments and cost centers.

`run.sh` builds the project into a `.dacpac` and publishes it with `sqlpackage`, which diffs the target database and applies only the changes.

The container is defined in `compose.yaml`: Microsoft's Azure SQL Database container (public preview, for development only), which runs natively on x64 and ARM64. It replaced Azure SQL Edge, which Microsoft retired in September 2025. Only this computer can connect to it, and its data lives in a named volume, so removing the container doesn't delete the databases. The same `azure-sql-dev` container is shared with the customer and Imalo apps; each app has its own database, and `compose.yaml` is identical in all three repos.

To manage it by hand:

```bash
docker compose up -d --wait        # start it, and wait until it's ready
docker compose stop                # stop it; the data stays
docker compose down --volumes      # delete the databases of all three apps and start over
```

---

## API / App Usage

Swagger UI is available at `https://localhost:7146/swagger` in Development, with a bearer-token scheme for trying calls by hand. There is also a Postman collection in `src/API/Postman/`.

| Area | Routes |
|---|---|
| Auth | `POST api/authentication/access-token` (rate-limited), `GET api/authentication/verify-token` |
| Employees | `POST create`, `GET get`, `GET all`, `GET export`, `GET insights`, `PATCH update`, `PATCH deactivate`, `PATCH reactivate`, `DELETE delete`, all under `api/employee/` |
| Salary | `GET api/employee/salary-history`, `POST api/employee/salary-history` |
| Audit log | `GET api/employee/audit-log`, `GET api/employee/audit-log/all`, `DELETE api/employee/audit-log/all` (needs the Employer role, `1801`) |
| Org structure | `GET all`, `GET get`, `POST create`, `PATCH update`, `DELETE delete`, `GET employees`, under each of `api/office/`, `api/department/` and `api/cost-center/` |
| Health | `GET /health` |

Every route except login and health requires a bearer token. Errors come back as RFC 9457 Problem Details.

---

## License & Notes

Personal learning project with no license file. Ask before reusing any of it.

- Logging out only clears the token from browser session storage. There is no server-side token revocation.
- Bulk delete in the UI loops over the single-employee endpoints rather than calling a bulk API.
- More detailed technical notes per layer are in [`ai_docs/`](ai_docs/index.md).
