# Architecture

Read when: you are new to this repo, a term is unclear, or the task crosses UI, API and database.
Last verified: 2026-12-26, ecd599bd

A learning full-stack CRUD app: an employer logs in and manages employee records, job info, salary history and the org structure (offices, departments, cost centers).

| Layer | Folder | Tech |
|---|---|---|
| UI | `src/UI/` | Angular 22 (zoneless, signals, Signal Forms, SSR) |
| API | `src/API/EmployeeManagementSystemApi/` | .NET 10 ASP.NET Core Web API, 4 projects + tests |
| DB | `src/DB/EmployeeManagement/` | SQL Server, SSDT `.sqlproj` deployed with `sqlpackage` |

- `build.sh` — build everything; starts nothing. `test.sh` — every check and test. `build-test.sh` — both.
- `publish.sh` — make the release files (API, dacpac, UI) in `output/`; deploys nothing.
- `run.sh` — start the Docker database, deploy the schema, then start the API and UI.
- `src/API/Postman/` — Postman collection for manual API calls.

## Architecture

```
Browser ──► Angular dev server :4205 (SSR via Express in Node)
              │  JSON over HTTPS, Authorization: Bearer <jwt>
              ▼
           ASP.NET Core API :7146
             WebAPI (controllers, ApiControllerBase.Reply, GlobalExceptionHandler)
               → BusinessLogic (Features/*: one handler per action; Contracts; validation; JWT)
               → I*Repository (declared in BusinessLogic, implemented by DataAccess/Repositories:
                 StoredProcedureExecutor, ADO.NET, typed SqlParameters)
             Domain (read models, enums, field lengths) is shared by all three
              │  stored procedures only
              ▼
           SQL Server (Azure SQL Database container "azure-sql-dev" :1433, database EmployeeManagement)
```

- **Result convention:** every mutating proc returns a `(Result, Message)` row. `Result = 0` means success; anything else is the HTTP status. The API wraps successes in `ResponseModel<T>` and turns every failure into RFC 9457 Problem Details.
- **Auth:** login returns a 15-minute JWT, kept in `sessionStorage`. The UI's `authGuard` verifies it before each protected route; an interceptor attaches it to every API call.
- **Org structure:** offices, departments and cost centers are small lookup tables that employees reference by nullable FK. Their list procs add head count and total gross salary.

## A request end to end (adding a raise)

1. `employee-details` → `SalaryHistoryService` → `POST api/employee/salary-history`.
2. `EmployeeController` → `CreateEmployeeSalaryHandler` validates the amount → `ISalaryRepository` calls `EmployeeSalary_Create` (append-only).
3. The proc's `(Result, Message)` row becomes a `ResponseModel`; `Reply()` returns it, or Problem Details for a non-success.
4. `EmployeeAuditLogger` writes a `SalaryChanged` row (best-effort). The details page reloads the employee, whose current salary is the latest entry already in effect.

## Sibling apps

`customer-management-system` and `imalo-education-webapp` are kept aligned on purpose: names, data types, error handling, logging, the database connection,
and a set of [identical UI files](../frontend/ui-conventions.md#files-shared-with-the-sibling-apps). All three share the `azure-sql-dev` container.

## Glossary

- **Employer** — the logged-in user (table `Employer`). **Employee** — the managed record.
- **StatusCode** — `1901` active, `1903` deactivated, `1904` test.
- **RoleCode** — `1801`, the only role.
- **Current gross salary** — the latest `EmployeeSalary` row already in effect (`EffectiveDate <= today`), by `EffectiveDate`, then `CreatedAt`.
- **Org unit** — an office, department or cost center.
