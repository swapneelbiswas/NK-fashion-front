import { ChangeDetectorRef, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AclService } from '@services/acl/acl.service';
import { AuthState } from '@services/auth/auth-role';
import { AuthService } from '@services/auth/auth-service';
import { AuthStateService } from '@services/auth/auth-state';
import { SessionSyncService } from '@services/auth/session-sync-service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

/** Creates a customer account. The email address is confirmed with a code. */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, PanelStatus, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.scss',
})
export class Register extends PanelBase {
  public firstName: string = String();
  public lastName: string = String();
  public email: string = String();
  public password: string = String();
  public code: string = String();
  /** True once a code was sent to the email address. */
  public isCodeSent: boolean = false;

  constructor(
    cd: ChangeDetectorRef,
    private readonly auth: AuthService,
    private readonly authState: AuthStateService,
    private readonly sessionSync: SessionSyncService,
    private readonly acl: AclService,
    private readonly router: Router,
  ) {
    super(cd);
  }

  /**
   * Emails the code, or creates the account once the code was entered.
   */
  public submit(): void {
    const email: string = this.email.trim();
    if (!this.firstName.trim() || !this.lastName.trim() || !email.includes('@') || !this.password) {
      this.error = 'Fill in all fields.';
      return;
    }
    if (!this.isCodeSent) {
      this.save(this.auth.sendEmailCode(email), 'We emailed you a code. Enter it below.', (): void => {
        this.isCodeSent = true;
      });
      return;
    }
    if (!this.code.trim()) {
      this.error = 'Enter the code from the email.';
      return;
    }
    this.save(
      this.auth.register({
        firstName: this.firstName.trim(),
        lastName: this.lastName.trim(),
        email,
        password: this.password,
        emailOtp: this.code.trim(),
      }),
      'Your account is ready.',
      (state: AuthState): void => {
        this.authState.set(state);
        this.sessionSync.notifyChange();
        this.router.navigateByUrl(this.acl.getDefaultRoute(state.role));
      },
    );
  }

  /**
   * Goes back to correct the email address or ask for another code.
   */
  public changeEmail(): void {
    this.isCodeSent = false;
    this.code = String();
    this.message = null;
    this.error = null;
  }
}
