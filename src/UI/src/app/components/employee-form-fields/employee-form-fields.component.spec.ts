import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { CostCenterService } from '../../services/cost-center.service';
import { DepartmentService } from '../../services/department.service';
import { OfficeService } from '../../services/office.service';
import { emptyEmployeeForm, employeeFormSchema } from './employee-form';
import { EmployeeFormFieldsComponent } from './employee-form-fields.component';

describe('EmployeeFormFieldsComponent', () => {
  const officeError = signal<string | null>(null);
  const departmentError = signal<string | null>(null);
  const costCenterError = signal<string | null>(null);

  beforeEach(() => {
    [officeError, departmentError, costCenterError].forEach((error) =>
      error.set(null),
    );

    TestBed.configureTestingModule({
      providers: [
        {
          provide: OfficeService,
          useValue: {
            offices: signal([]),
            error: officeError,
            loadOffices: vi.fn(),
          },
        },
        {
          provide: DepartmentService,
          useValue: {
            departments: signal([]),
            error: departmentError,
            loadDepartments: vi.fn(),
          },
        },
        {
          provide: CostCenterService,
          useValue: {
            costCenters: signal([]),
            error: costCenterError,
            loadCostCenters: vi.fn(),
          },
        },
      ],
    });
  });

  const shownError = async (): Promise<string | undefined> => {
    const fixture = TestBed.createComponent(EmployeeFormFieldsComponent);
    fixture.componentRef.setInput(
      'form',
      TestBed.runInInjectionContext(() =>
        form(signal(emptyEmployeeForm()), employeeFormSchema),
      ),
    );
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return element.querySelector('[role="alert"]')?.textContent.trim();
  };

  it('shows no error when all lists load', async () => {
    expect(await shownError()).toBeUndefined();
  });

  it.each([
    ['offices', officeError],
    ['departments', departmentError],
    ['cost centers', costCenterError],
  ])('says so when the %s fail to load', async (list, error) => {
    error.set(`Failed to load ${list}`);

    expect(await shownError()).toBe(`Failed to load ${list}`);
  });
});
