import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { EmployeeService } from '@services/employee/employee.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

/** Opened from an invitation email: the new employee chooses a password. */
@Component({
  selector: 'app-accept-invitation',
  standalone: true,
  imports: [FormsModule, PanelStatus, RouterLink],
  templateUrl: './accept-invitation.html',
  styleUrl: './accept-invitation.scss',
})
export class AcceptInvitation extends PanelBase implements OnInit {
  public password: string = String();
  public repeated: string = String();
  public isAccepted: boolean = false;
  /** True if the link has everything the API needs. */
  public isLinkComplete: boolean = false;
  private userId: string = String();
  private token: string = String();

  constructor(
    cd: ChangeDetectorRef,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly employees: EmployeeService,
  ) {
    super(cd);
  }

  /**
   * Reads the link, then takes the token out of the address bar and history.
   */
  public ngOnInit(): void {
    const params: ParamMap = this.route.snapshot.queryParamMap;
    this.userId = params.get('userId') ?? String();
    this.token = params.get('token') ?? String();
    this.isLinkComplete = !!this.userId && !!this.token;
    if (this.token) history.replaceState(history.state, String(), this.router.url.split('?')[0]);
  }

  /**
   * Saves the password.
   */
  public submit(): void {
    if (!this.password || this.password !== this.repeated) {
      this.error = 'Enter the same password twice.';
      return;
    }
    this.save(
      this.employees.acceptInvitation({ userId: this.userId, token: this.token, password: this.password }),
      'Your account is ready.',
      (): void => {
        this.isAccepted = true;
      },
    );
  }
}
