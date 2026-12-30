# Index

Open only the rows that match the task.

| Read when... | File | Lines |
|---|---|---|
| New here, a term is unclear, or the task crosses UI, API and database | [architecture/overview](architecture/overview.md) | 58 |
| Endpoints, handlers, repositories, validation, 4xx/5xx errors, login and JWT, settings, logging | [backend/api](backend/api.md) | 141 |
| Tables, columns, stored procedures, seed data; lifecycle, current-salary and org-unit rules | [backend/database](backend/database.md) | 93 |
| Pages, routes, services, data loading, forms, sign-in, SSR | [frontend/app](frontend/app.md) | 92 |
| The `/charts` page and chart components | [frontend/charts](frontend/charts.md) | 18 |
| Any template, CSS, message or name; files shared with the sibling apps | [frontend/ui-conventions](frontend/ui-conventions.md) | 67 |
| Adding or running tests, one test only, what no test covers | [testing/testing](testing/testing.md) | 41 |
| Build or start fails; Docker, TLS certificate, test login; release files | [workflows/build-and-run](workflows/build-and-run.md) | 100 |
| Several agents at once, worktrees | [workflows/multi-agent](workflows/multi-agent.md) | 36 |

## Feature map

In `src/API/EmployeeManagementSystemApi/`, `Features/` is in `EmployeeManagementSystem.BusinessLogic/` and `Tests/` is `EmployeeManagementSystem.Tests/`. UI paths are under
`src/UI/src/app/`, procs under `src/DB/EmployeeManagement/StoredProcedures/`. Specs sit beside their UI file. Every endpoint is also called in `Tests/Endpoints/`.

| Feature | Frontend | Backend | Tests |
|---|---|---|---|
| Login | `components/user-login/`, `services/auth*.ts` | `Features/Auth/`, `Employer_*.sql` | `Tests/Features/Auth/`, `Tests/Security/` |
| Employee list, bulk actions, CSV | `components/employee-list/` | `Features/Employees/`, `Employee_List.sql` | `Tests/Features/Employees/` |
| Employee create, edit, details | `components/employee-form-fields/`, `employee-details/` | `Features/Employees/`, `Employee_*.sql` | `Tests/Features/Employees/`, `Tests/Validations/` |
| Salary history | `services/salary-history.service.ts`, `components/employee-details/` | `Features/Salaries/`, `EmployeeSalary_*.sql` | `Tests/Features/Salaries/` |
| Offices, departments, cost centers | `components/organization/` | `Features/Offices/`, `Departments/`, `CostCenters/` | `Tests/Features/OrgHandlersTests.cs` |
| Audit log | `components/global-audit-log/` | `Features/AuditLog/`, `EmployeeAuditLog_*.sql` | `Tests/Features/AuditLog/` |
| Charts | `components/charts/` | `Features/Employees/GetEmployeeInsightsHandler.cs`, `Report_GetEmployeeInsights.sql` | `charts-data.spec.ts`, `Tests/Features/Employees/` |
| Test-data generator | `components/about/`, `utils/random-employee.ts` | the normal create endpoints | `random-employee.spec.ts` |

For people, not for tasks: `README.md`, `ARCHITECTURE_AND_DESIGN.md`, `Documentation/`.
