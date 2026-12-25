# Database

Read when: changing a table, column, stored procedure, seed data, or a rule enforced in SQL (lifecycle, current salary, org units).
Last verified: 2026-12-25, 49b5189b

The `EmployeeManagement` SQL Server database, as an SSDT project under `src/DB/EmployeeManagement/`. All access goes through stored procedures.

- `Tables/`:
  - `Employee`, `EmployeeAddress`, `Employer`;
  - `EmployeeAuditLog`;
  - `Office`, `Department`, `CostCenter`;
  - `EmployeeSalary`.
- `StoredProcedures/` — procs named `<Entity>_<Verb>`, for example `Employee_List`, `EmployeeSalary_Create` and `Office_Delete`.
- `Scripts/PostDeployment/` — `PostDeployment.sql` `:r`-includes `Seed_Employer`, `Seed_Office`, `Seed_Department` and `Seed_CostCenter`.

## Tables

- **`Employee`:**
  - `EmployeeId` (`NEWSEQUENTIALID()`);
  - `FirstName`, `LastName`;
  - `Email` (unique) and `PhoneNumber` (`VARCHAR(15)`, unique);
  - `Gender` (`TINYINT`, 0/1/2);
  - `BirthDate` and `HireDate` (`DATE`, nullable);
  - `StatusCode` (`SMALLINT`, default 1901) and `StatusCodeBeforeDeactivation` (nullable, `1901` or `1904`; see the lifecycle below);
  - nullable FKs `OfficeId`, `DepartmentId`, `CostCenterId`, each indexed;
  - `AccountCreatedAt` (when the row was created here; `HireDate` is when they were actually hired), `LastInteractionAt`.
- **`EmployeeAddress`:** one row per employee. `EmployeeId` is both the primary key and the foreign key. Every column is `NOT NULL`.
- **`Employer`:**
  - `Username` is the primary key;
  - `PasswordHash` `BINARY(32)` and `PasswordSalt` `BINARY(16)`;
  - `RoleCode`.
- **`Office`, `Department`, `CostCenter`:** small lookup tables with GUID keys. `CostCenter.Code` is unique.
- **`EmployeeSalary`:**
  - `EmployeeSalaryId` is an `INT IDENTITY`;
  - `EmployeeId`, `GrossSalary` `DECIMAL(12,2)`, `EffectiveDate`, `CreatedAt`;
  - it is **append-only**: no edit or delete.
- **`EmployeeAuditLog`:**
  - `EmployeeAuditLogId` is an `INT IDENTITY`;
  - `ActionType` is `Created`, `Edited`, `Deactivated`, `Reactivated`, `Deleted` or `SalaryChanged`;
  - it has **no FK** to `Employee`, so history survives a delete.

## Procedures

- **`Employee_List`:** paged with `OFFSET`/`FETCH`. Optional `@OfficeId`, `@DepartmentId` and `@CostCenterId` narrow it to one org unit. It searches with `LIKE` (wildcards escaped) and sorts through a `CASE` `ORDER BY` (no dynamic SQL). It returns two result sets, the total count and then the page, so an empty page past the end still reports the right total. Every sort ends on `EmployeeId`, so equal names page deterministically. `/export` reuses it with page size 5000 and returns `400` when more rows match.
- **Current salary:** `Employee_Get` and `Employee_List` add `CurrentGrossSalary` via `OUTER APPLY (TOP 1 … WHERE EffectiveDate <= today ORDER BY EffectiveDate DESC, CreatedAt DESC)`, so a future-dated raise counts only once it takes effect. The department, office and cost-center totals use the same rule.
- **`Employee_Get`:** one `IF` branch each for id, phone number and email, so each gets an index seek.
- **`Employee_Update`:** a partial update (`ISNULL(@x, column)`) that updates the employee and address rows in one transaction.
- **Employee create/update:** check that the office, department and cost center exist first, and return `400` if one doesn't.
- **`{Office,Department,CostCenter}_List`:** unpaginated. They add `EmployeeCount` and `TotalGrossSalary`.
- **`<Org>_Delete`:** returns `409` while any employee still references the row.
- **`Report_GetEmployeeInsights`:** feeds the charts page with one row per employee and no names or contact details: `StatusCode`, `Gender`, `BirthDate`, `HireDate`, `DepartmentName`, `OfficeName` and `CurrentGrossSalary` (the same current-salary rule as above). A second result set holds the salary history (`EmployeeId`, `EffectiveDate`, `GrossSalary`): nothing dated in the future, and one row per employee and date, the latest entry winning. `EmployeeId` only joins the two sets in `EmployeeRepository` and isn't sent to the UI. The UI does the grouping.
- **`Employee_ListByOffice`/`ByDepartment`/`ByCostCenter`:** the employees assigned to one office, department or cost center. The UI now uses them only for the head count on the details pages; the employee tables there use `Employee_List` with a filter.
- **`EmployeeAuditLog_List`:** paged. The total is a separate first result set, so an empty page still reports the right total.

## Employee lifecycle (enforced in the procs)

- New employees are active (`1901`). The generator creates test employees (`1904`).
- `Deactivate` needs an employee that isn't already deactivated; it saves the current status in `StatusCodeBeforeDeactivation`. `Reactivate` needs a deactivated one and restores that status, so a Test record stays Test. Otherwise the result is `409`.
- `Delete` needs status `1903` or `1904`. It deletes the address, then the salary rows, then the employee, in one transaction.
- Email and phone number duplicates are checked first (`409`). The unique constraints catch the race window, and the `CATCH` maps errors 2601/2627 to the same `409`.
- Creating an employee sets no salary. The first salary is added through `EmployeeSalary_Create`, like any later raise.

## Error handling (all procs)

- Every proc starts with `SET NOCOUNT ON; SET XACT_ABORT ON`.
- Expected outcomes come back as `(Result, Message)` rows:
  - `400`: a referenced row is missing;
  - `404`: not found;
  - `409`: a duplicate or a state conflict.
- Multi-statement writes use `TRY` / `BEGIN TRANSACTION` / `CATCH` → `ROLLBACK` + `THROW`. Nothing returns `ERROR_MESSAGE()`.

## Naming and data types (shared by all three apps)

- **Naming:**
  - PascalCase everywhere, with no `tbl_`/`usp_`/`sp_` prefixes.
  - Tables are singular.
  - The primary key is `<Table>Id`.
  - A column doesn't repeat its table's name (`Office.Name`).
  - Column suffixes: `…At` is a UTC `DATETIME2(3)`, `…Date` is a `DATE`, `…Code` is a checked code.
  - Constraints are always named: `PK_`, `FK_`, `UQ_`, `CK_`, `DF_`, `IX_`.
- **Types:**
  - Entity keys are `UNIQUEIDENTIFIER` + `NEWSEQUENTIALID()`; history keys are `INT IDENTITY`.
  - Names are `NVARCHAR(100)`, email is `NVARCHAR(254)`, phone number is `VARCHAR(15)` (digits only).
  - Money is `DECIMAL(12,2)`.
  - Timestamps are written with `SYSUTCDATETIME()`.
- **Parameters:** every parameter has exactly its column's type. A `VARCHAR` column compared with an `NVARCHAR` parameter loses its index seek.
- **API/UI names:** JSON and TypeScript names are the camelCase column names. A code column loses its `Code` suffix in C# and TypeScript: `StatusCode` → `status`.

## Gotchas

- Keep `run.sh`'s deploy (`sqlpackage` publish) as the only way the schema changes. There are no migration scripts.
- Org FKs are `NO ACTION`. Deleting an office, department or cost center is blocked while it's in use; there is no cascade.
- There are no unit tests for procs. They are exercised by running the real stack.
