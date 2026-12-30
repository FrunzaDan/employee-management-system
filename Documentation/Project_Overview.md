# Employee Management System — Project Overview

## What is it?

The Employee Management System is a web application for an employer to keep track of their staff and how the company is organised.

After signing in, the employer can:

- add, look up, edit, deactivate and delete employees;
- record each employee's job details: hire date, office, department and cost center;
- keep a **salary history** per employee, where every raise is a new dated entry rather than an overwritten number;
- manage the organisation itself: **offices**, **departments** and **cost centers**, each with its own headcount and total payroll;
- look at a charts page about the workforce, pay and salary growth;
- read a full history (audit log) of every change made to an employee;
- export the employee list to a CSV file.

It runs on your own computer: a web page in the browser, a server program behind it, and a database that holds all the records.

## Why it exists

This is the sibling of the **Customer Management System**. Both share the same stack, layering and conventions, so a technique learned in one carries straight over to the other. The employee domain adds things the customer app doesn't have, such as data that changes over time (salaries) and an organisational structure that employees belong to. Like its sibling, it's a learning project that I keep updating whenever I want to try something new.

---

## The big picture

The app is made of three separate parts that only talk to each other over the network:

```
┌──────────────────────┐   HTTPS + JSON     ┌──────────────────────┐   stored procedures   ┌──────────────────────┐
│  Angular UI          │ ─────────────────► │  ASP.NET Core API    │ ────────────────────► │  SQL Server          │
│  (what you see)      │ ◄───────────────── │  (the rules)         │ ◄──────────────────── │  (the data)          │
│  localhost:4205      │   login token in   │  localhost:7146      │                       │  Docker, port 1433   │
└──────────────────────┘   every request    └──────────────────────┘                       └──────────────────────┘
```

1. **The UI** (user interface) is what the employer sees in the browser: forms, tables, charts and buttons.
2. **The API** receives requests from the UI, checks that the employer is signed in and that the data makes sense, then asks the database to read or write.
3. **The database** stores everything: employees, addresses, salaries, offices, departments, cost centers, the audit log and the employer account.

---

## The building blocks

### 1. The UI — `src/UI/`

An **Angular 22** single-page application. The browser loads it once, and from then on pages change without full reloads.

| Area | What it does |
|---|---|
| Login page | Exchanges the employer's username and password for a login token. |
| Employee list | A table with search, sorting and paging. Bulk actions deactivate or delete many employees at once. |
| Employee details | The record, job info, salary history (with a form to add a raise) and the audit trail. |
| Add / edit employee | Forms with validation, including office, department and cost center pickers. |
| Offices / Departments / Cost centers | One admin page each: a table with headcount and total gross salary, an inline add/edit form, and a quick view of the employees in each unit. Each unit also has its own details page. |
| Charts | Key numbers at the top, then sections for the workforce, pay and salary growth. |
| Audit log | Every change made in the app, newest first. |
| About | A switch to log API calls to the browser console, and a button that generates 50 random test employees, each with a salary history. |

Some details worth knowing:

- **Server-side rendering (SSR):** a small Node/Express server delivers the app. The login page is built ahead of time, so it shows straight away; the pages behind the login are rendered in the browser, because only the browser knows who is signed in.
- **Signals and "zoneless":** the UI uses Angular's newer reactive model (signals), which updates only the parts of the page that changed.
- **Hand-made charts:** no charting library. Bars, lines, donuts, a histogram and a scatter plot are all drawn as SVG by the app's own components.
- **Health banner:** every 15 seconds the UI checks the API, and shows "API is not running" if it's down.

### 2. The API — `src/API/EmployeeManagementSystemApi/`

An **ASP.NET Core Web API** on **.NET 10**, split into four projects:

| Project | Job |
|---|---|
| `WebAPI` | The front door. Receives HTTP requests, checks the login token, applies rate limiting and returns responses. Holds the controllers (employee, office, department, cost center, authentication). |
| `BusinessLogic` | The rules. One small "handler" class per action (create employee, add salary, delete office, …). Validates input, writes the audit log, checks passwords and issues login tokens. |
| `DataAccess` | Talks to SQL Server. Each method calls one stored procedure and turns the result rows into C# objects. |
| `Domain` | Shared vocabulary: the shapes of an employee, a salary entry, an office, plus status codes and field lengths. |

There is also a `Tests` project and a **Postman** collection in `src/API/Postman/`.

### 3. The database — `src/DB/EmployeeManagement/`

A **SQL Server** database defined as an SSDT project (plain `.sql` files that build into a deployable package).

| Table | Holds |
|---|---|
| `Employee` | Name, email, phone, gender, birth date, hire date, status, and links to an office, department and cost center. |
| `EmployeeAddress` | One address per employee. |
| `EmployeeSalary` | Every salary entry: amount, the date it takes effect, and when it was recorded. Entries are only ever added, never edited or deleted. |
| `Office`, `Department`, `CostCenter` | The organisational units employees belong to. |
| `EmployeeAuditLog` | Who did what to which employee, and when. |
| `Employer` | The login account: username, hashed password, salt and role. |

All access goes through **stored procedures** (named SQL routines such as `Employee_List`, `EmployeeSalary_Create` or `Office_Delete`). Seed scripts add the test employer account and a set of demo offices, departments and cost centers.

---

## How the pieces talk to each other

### Signing in

1. The employer types a username and password.
2. The UI sends them to `POST /api/authentication/access-token`.
3. The API reads the stored hash and salt, hashes the typed password the same way, and compares.
4. On a match it returns a **JWT**, a signed token valid for 15 minutes.
5. The UI keeps the token in session storage and attaches it to every request. Before each page, it checks the token is still valid; if not, it sends the employer back to the login page.

### A typical request: giving someone a raise

```
Employee details page ──► SalaryHistoryService (UI) ──► POST /api/employee/salary-history
                                                               │
                                                               ▼
                                                      EmployeeController (WebAPI)
                                                               │
                                                               ▼
                                                      CreateEmployeeSalaryHandler (BusinessLogic)
                                                        • checks the amount and date
                                                               │
                                                               ▼
                                                      SalaryRepository (DataAccess)
                                                        • EXEC EmployeeSalary_Create @…
                                                               │
                                                               ▼
                                                      SQL Server returns (Result, Message)
                                                               │
                                                               ▼
                                                      Audit log entry "SalaryChanged"
                                                               │
                                                               ▼
                         Details page reloads the employee with the new current salary
```

### What goes over the wire

- **Format:** JSON with camelCase names that mirror the database columns.
- **Successes** are wrapped in `{ status, responseMessage, data }`.
- **Errors** use the standard "Problem Details" format (RFC 9457): `400` for bad input, `404` for not found, `409` for duplicates or conflicts (for example deleting an office that still has employees), `429` for too many login attempts.
- **Stored procedures that change data** return one row, `(Result, Message)`. `0` means success; anything else is the HTTP status to send back.

### How "current salary" is decided

An employee's current salary is the most recent salary entry **that has already taken effect** (effective date on or before today). If two entries share a date, the one recorded last wins. This means you can enter a raise that starts next month, and it only shows up as the current salary once that day arrives. The same rule is used everywhere: the employee list, the details page, the department/office/cost-center totals and the charts.

### Lists, paging and search

Search, sort and paging all run in SQL; the browser receives only the current page and a total count. The same list procedure can be narrowed to one office, department or cost center, which is how the org-unit pages show "their" employees.

### Charts

The API sends one anonymous row per employee (status, gender, birth date, hire date, department, office, current salary) plus each person's salary history. The browser does all the grouping. Some charts and what they show:

- **Workforce:** hires over time, how today's team was built, status and gender, age groups, years of service, headcount per department and office.
- **Pay:** salary distribution, payroll share per department, average salary by department and by gender (with a sentence describing the pay gap), and a scatter plot of pay against years of service with a trend line.
- **Salary growth:** median salary year by year, raises per year, and yearly pay growth per department.

---

## Packages and tools, and why they're used

### UI

| Package | Why |
|---|---|
| `@angular/*` (core, router, forms, common, cdk) | The framework, routing, and Signal Forms for the employee and org-unit forms. |
| `@angular/ssr`, `@angular/platform-server`, `express` | Server-side rendering and prerendering. |
| `bootstrap` | Base styling and layout, with the app's own look on top. |
| `rxjs` | Streams of events such as HTTP calls and debounced search. |
| `vitest`, `jsdom` | Unit tests running in Node with a simulated browser. |
| `eslint`, `angular-eslint`, `prettier` | Code style checks and formatting. |

### API

| Package | Why |
|---|---|
| `Microsoft.AspNetCore.Authentication.JwtBearer` | Validates the login token on each request. |
| `Microsoft.IdentityModel.JsonWebTokens` | Creates the login token. |
| `Microsoft.Data.SqlClient` | Connects to SQL Server and runs the stored procedures (no ORM). |
| `Microsoft.AspNetCore.OpenApi`, `Swashbuckle.AspNetCore.SwaggerUI` | API description and the Swagger page for trying calls. |
| `Microsoft.Extensions.Options` / `Logging` / `DependencyInjection` | Settings, logging and wiring classes together. |
| `xunit.v3`, `Moq`, `Microsoft.AspNetCore.Mvc.Testing`, `NetArchTest.Rules` | Unit tests, fake repositories, in-memory API tests, and a check that the projects only reference each other in the allowed direction. |

### Database and tooling

| Tool | Why |
|---|---|
| **Azure SQL Database container** (Docker) | Microsoft's SQL engine for local development. Runs natively on Apple Silicon Macs, Windows (WSL2) and Linux. In public preview. |
| **SSDT / `Microsoft.Build.Sql`** | The schema lives in source control as `.sql` files. |
| **`sqlpackage`** | Publishes the schema, applying only the differences to the live database. |
| **Docker Desktop** | Runs the database container. |

---

## Security, in short

- Passwords are stored as salted PBKDF2-SHA256 hashes (100,000 rounds), compared in constant time.
- Login tokens last 15 minutes and are signed, so they can't be forged.
- Login is limited to 5 attempts per minute per IP address.
- Only the UI's own address may call the API from a browser (CORS).
- SQL parameters are always typed, never glued into SQL text.
- Clearing the global audit log requires the employer role (`1801`).

---

## Setting it up (for future me)

### What you need installed

- .NET 10 SDK (pinned in `global.json`)
- Node.js 22, 24 or 26 with npm
- Docker Desktop
- A trusted dev certificate: `run.sh` sets it up the first time (or run `dotnet dev-certs https --trust` once)

### Run everything

```bash
./run.sh
```

It starts Docker and the `azure-sql-dev` container, builds and publishes the database, starts the API on `https://localhost:7146`, makes Node trust the API's certificate, then starts the UI on `http://localhost:4205` and opens the browser. `Ctrl+C` stops the API and UI; the database keeps running.

**Test login:** `TestEmployerID` / `Employer123`

### Build and test without starting anything

```bash
./build.sh             # build only
./build-test.sh        # build, check and test; --skip-tests leaves out the tests
./test.sh              # check and test only, compiling just what changed
./publish.sh           # builds, then makes the release files in output/
```

### Useful addresses

| What | Where |
|---|---|
| UI | `http://localhost:4205` |
| API | `https://localhost:7146` |
| Swagger | `https://localhost:7146/swagger` |
| Health check | `https://localhost:7146/health` |
| Database | `localhost,1433`, database `EmployeeManagement`, user `sa` |
| Logs from `run.sh` | `.run/` |

### Where to change things

| To change… | Look in… |
|---|---|
| API settings (JWT, CORS, connection strings) | `src/API/.../EmployeeManagementSystem.WebAPI/appsettings.json` |
| The API address the UI calls, validation patterns | `src/UI/src/environments/environment.ts` |
| Tables and stored procedures | `src/DB/EmployeeManagement/Tables/` and `StoredProcedures/` |
| Seed data (employer, offices, departments, cost centers) | `src/DB/EmployeeManagement/Scripts/PostDeployment/` |
| Database password, port, container | Environment variables read by `run.sh` (`SQL_SA_PASSWORD`, `SQL_PORT`, …) |

---

## Decisions and why I made them

- **Salaries as a history, not a single number.** Real payroll needs to answer "what did this person earn last year?" and "when was their last raise?". Keeping every entry makes the salary-growth charts possible and means a raise can be entered ahead of time.
- **Salary entries are never edited or deleted.** A mistake is corrected by adding a new entry. That keeps the history trustworthy.
- **Offices, departments and cost centers as their own tables.** Employees point to them, so renaming a department changes it everywhere at once, and each unit can show its own headcount and payroll. Deleting a unit is blocked while employees still belong to it, so nobody ends up pointing to something that no longer exists.
- **Stored procedures, no ORM.** Same reason as the customer app: to really learn SQL Server, and to keep the important rules inside a database transaction.
- **The same shape as the customer app.** Same layers, same naming, same error format, same chart components, so I can move between the two without relearning anything.
- **Schema as code with `sqlpackage`.** No migration scripts. The `.sql` files describe the target, and the tool works out the changes.
- **One shared SQL Server container.** The customer, employee and Imalo apps each have their own database in the same `azure-sql-dev` container.
- **"Deactivate before delete".** An active employee can't be deleted in one click. Generated test employees skip this so they're easy to clean up.
- **The audit log has no foreign key to the employee**, so a deleted employee's history stays.

---

## Interesting bits

- **Future raises are handled correctly.** A raise dated next month is stored now but only becomes the "current salary" when its date arrives, everywhere in the app at once.
- **The test-data generator** gives each fake employee 2 to 6 salary entries: a starting salary between 3,000 and 9,000 RON on their hire date, then raises of 3–15% on random dates up to today.
- **The scatter chart** (pay vs. years of service) lets you switch departments on and off, and the trend line is recalculated for whatever is visible and described in a sentence.
- **The audit log tracks people.** Employee changes and salary changes are logged; changes to offices, departments and cost centers are not.
- **Accessibility** is part of the design: one heading per page, keyboard-friendly tables and charts, and no animations for people who've asked their system for reduced motion.

## Glossary

| Term | Meaning |
|---|---|
| Employer | The person signed in to the app. |
| Employee | A record the employer manages. |
| Org unit | An office, department or cost center. |
| Status | `1901` active, `1903` deactivated, `1904` test. |
| Current gross salary | The latest salary entry that has already taken effect. |
| JWT | The signed login token sent with every request. |
| Stored procedure | A named SQL routine stored in the database, called by the API. |

For deeper per-layer notes see [`ai_docs/`](../ai_docs/index.md), and for the full architecture write-up see [`ARCHITECTURE_AND_DESIGN.md`](../ARCHITECTURE_AND_DESIGN.md).
