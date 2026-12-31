import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CreateEmployeeRequest, EmployeeResponse, EmployeeRole } from '@models/nk-fashion.model';
import { AuthStateService } from '@services/auth/auth-state';
import { EmployeeService } from '@services/employee/employee.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

/**
 * Employee accounts. Administrators can invite staff; only the owner account
 * can change roles and block accounts.
 */
@Component({
  selector: 'app-staff-panel',
  standalone: true,
  imports: [FormsModule, PanelStatus],
  templateUrl: './staff-panel.html',
  styleUrl: './staff-panel.scss',
})
export class StaffPanel extends PanelBase implements OnInit {
  public employees: EmployeeResponse[] | null = null;
  public invitation: CreateEmployeeRequest | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly employeeService: EmployeeService,
    private readonly authState: AuthStateService,
  ) {
    super(cd);
  }

  /**
   * Loads the employees.
   */
  public ngOnInit(): void {
    this.reload();
  }

  /**
   * @returns Whether the owner is signed in.
   */
  public get isOwner(): boolean {
    return !!this.authState.get()?.is_super_admin;
  }

  /**
   * Loads the employees this user may see.
   */
  public reload(): void {
    this.load(this.employeeService.getEmployees(), (employees: EmployeeResponse[]): void => {
      this.employees = employees;
    });
  }

  /**
   * Opens the invitation form.
   */
  public startInvitation(): void {
    this.invitation = { email: String(), fullName: String(), role: 'Staff' };
  }

  /**
   * Sends the invitation by email.
   */
  public invite(): void {
    if (!this.invitation) return;
    if (!this.invitation.fullName.trim() || !this.invitation.email.includes('@')) {
      this.error = 'Enter a name and an email address.';
      return;
    }
    this.save(this.employeeService.inviteEmployee(this.invitation), 'The invitation was sent.', (): void => {
      this.invitation = null;
      this.reload();
    });
  }

  /**
   * Changes an employee's role.
   *
   * @param employee The employee.
   * @param role The new role.
   */
  public setRole(employee: EmployeeResponse, role: EmployeeRole): void {
    this.save(
      this.employeeService.updateRole(employee.id, role),
      `${employee.fullName} now has the role ${role}.`,
      (): void => this.reload(),
    );
  }

  /**
   * Blocks an employee's account, or allows it again.
   *
   * @param employee The employee.
   */
  public toggleActive(employee: EmployeeResponse): void {
    this.save(
      this.employeeService.updateStatus(employee.id, !employee.isActive),
      `${employee.fullName} was ${employee.isActive ? 'blocked' : 'activated'}.`,
      (): void => this.reload(),
    );
  }
}
