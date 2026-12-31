import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DeviceDetectorService } from 'ngx-device-detector';
import { finalize } from 'rxjs';
import { environment } from '@env/environment';
import { RoleAclConfig } from '@models/acl.model';
import { AuthLoginRequest } from '@models/auth.model';
// service
import { AclService } from '@services/acl/acl.service';
import { AuthState, UserType } from '@services/auth/auth-role';

import { AuthService } from '@services/auth/auth-service';
import { AuthStateService } from '@services/auth/auth-state';
import { SessionSyncService } from '@services/auth/session-sync-service';
// shared components
import { LoaderComponent } from '@shared-components/loader/loader';
import { Toaster } from '@shared-components/toaster/toaster';
import { apiErrorMessage } from '@utils/api-error';
import { maxLengthFromConfig } from '@utils/input-validation/common.validator';
import { HalfWidthInputDirective } from '@utils/input-validation/half-width-input.directive';
import { VALIDATION_LIMITS } from '@utils/input-validation/validation.config';
import { LoginLabels, ToasterMessages } from '@utils/ln/jp-localization';

export type ApiRole = '0' | '1' | '2' | '3';

export const UI_TO_API_ROLE: Record<UserType, ApiRole> = {
  admin: '0',
  manager: '1',
  cashier: '2',
  customer: '3',
  leader: '1',
  staff: '2',
  'hospital-staff': '3',
};

interface DeviceInfo {
  userAgent: string;
  os: string;
  os_version: string;
  browser: string;
  browser_version: string;
  device: string;
  model: string | null;
  screen: {
    width: number;
    height: number;
    pixelRatio: number;
  };
  type: 'mobile' | 'tablet' | 'desktop';
}

/**
 * Login component responsible for displaying
 * role-based login information and handling
 * navigation after login.
 */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoaderComponent, Toaster, HalfWidthInputDirective, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnInit {
  form!: FormGroup;

  public LIMITS = VALIDATION_LIMITS;
  public readonly labels = LoginLabels;

  deviceInfo: DeviceInfo | undefined;

  /** Customers can create an account when real accounts are used. */
  public readonly canRegister: boolean = !environment.mock_auth;

  passwordVisible = false;
  loading = false;

  toasterMessage: string | null = null;
  toasterType: 'error' | 'success' | 'info' = 'error';

  /**
   * Current user role derived from the route parameter or data.
   */
  userType!: UserType;
  /**
   * Image path displayed on the login screen based on user role.
   */
  loginImage: string | null = null;
  /**
   * Localized text label displayed for the selected user role.
   */
  loginText: string | null = null;
  loginTitle: string = 'LOGIN';
  loginSubtitle: string = 'Enter credentials to proceed';

  loginForm!: ReturnType<FormBuilder['group']>;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private authState: AuthStateService,
    private aclService: AclService,
    private router: Router,
    private route: ActivatedRoute,
    private sessionSync: SessionSyncService,
    private cd: ChangeDetectorRef,
    private deviceService: DeviceDetectorService,
  ) {}

  /**
   * Indicates whether the currently authenticated user is an administrator.
   *
   * @returns True if admin.
   */
  get isAdmin(): boolean {
    return this.authState.role === 'admin';
  }

  /**
   * Indicates whether the currently authenticated user is a Manager.
   *
   * @returns True if manager or leader.
   */
  get isLeader(): boolean {
    return this.authState.role === 'manager' || this.authState.role === 'leader';
  }

  /**
   * Indicates whether the currently authenticated user is a Cashier / Staff.
   *
   * @returns True if cashier or staff.
   */
  get isStaff(): boolean {
    return this.authState.role === 'cashier' || this.authState.role === 'staff';
  }

  /**
   * Initializes the component by extracting the user type
   * from the route data or param and setting role-specific UI data from ACL.
   */
  ngOnInit(): void {
    this.initForm();

    // Capture device info on init
    this.deviceInfo = {
      userAgent: this.deviceService.userAgent(),
      os: this.deviceService.os(),
      os_version: this.deviceService.os_version(),
      browser: this.deviceService.browser(),
      browser_version: this.deviceService.browser_version(),
      device: this.deviceService.device(),
      model: null,
      screen: {
        width: window.screen.width,
        height: window.screen.height,
        pixelRatio: window.devicePixelRatio,
      },
      type: this.deviceService.isMobile()
        ? 'mobile'
        : this.deviceService.isTablet()
          ? 'tablet'
          : 'desktop',
    };

    // Extract role from route data or paramMap
    const roleFromData: string | undefined = this.route.snapshot.data['role'] as string | undefined;
    const roleFromParam: string | null = this.route.snapshot.paramMap.get('userType');
    const urlSegment: string = this.router.url.split('/')[1]?.split('?')[0] || 'admin';

    const rawRole: string = roleFromData || roleFromParam || urlSegment || 'admin';
    const canonicalRole: string = this.aclService.resolveCanonicalRole(rawRole);
    this.userType = canonicalRole as UserType;

    const roleAcl: RoleAclConfig | null = this.aclService.getRoleConfigSync(canonicalRole);
    if (roleAcl) {
      this.loginTitle = roleAcl.loginTitle;
      this.loginSubtitle = roleAcl.loginSubtitle;
      this.loginImage = roleAcl.loginImage;
      this.loginText = roleAcl.name;
    } else {
      this.loginImage = '/assets/images/store/hero-saree.svg';
      this.loginText = 'System Admin';
      this.loginTitle = 'LOGIN';
      this.loginSubtitle = 'Enter your credentials to continue';
    }

  }

  /**
   * Initializes the reactive form with validation rules.
   */
  private initForm(): void {
    this.loginForm = this.fb.group({
      userId: [
        null,
        [
          Validators.required,
          maxLengthFromConfig(VALIDATION_LIMITS.EMAIL_MAX),
        ],
      ],
      password: [
        null,
        [
          Validators.required,
          maxLengthFromConfig(VALIDATION_LIMITS.LONG_TEXT_MAX),
        ],
      ],
    });
  }

  /**
   * Navigates to the appropriate top landing page
   */
  goToLanding() {
    this.router.navigate(['/landing']);
  }

  /**
   * show/hide password functionality
   */
  togglePassword() {
    this.passwordVisible = !this.passwordVisible;
  }

  /**
   * login functionality
   */
  onLogin(): void {
    // Prevent double submit
    if (this.loading) return;

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.loading = true;

    const payload: AuthLoginRequest = {
      user_id: this.loginForm.value.userId!,
      password: this.loginForm.value.password!,
      role: UI_TO_API_ROLE[this.userType] || '0',
    };

    this.auth.loginApi(payload).pipe(
      finalize(() => {
        this.loading = false;
        this.cd.detectChanges();
      }),
    ).subscribe({
      next: (state: AuthState) => {
        const target: string = this.aclService.getDefaultRoute(state.role);

        this.authState.set(state);
        this.sessionSync.notifyChange();

        this.router.navigateByUrl(target);
      },
      error: (err) => {
        console.error('[Login] onLogin error:', err);
        this.triggerToaster(apiErrorMessage(err, ToasterMessages['loginFailed']), 'error');
      },
    });
  }


  /**
   * Shows a toaster notification and auto-clears it after 3 seconds.
   *
   * @param message - The message to display in the toaster.
   * @param type - The type of toaster: 'error', 'success', or 'info'.
   */
  private triggerToaster(message: string, type: 'error' | 'success' | 'info'): void {
    this.toasterMessage = message;
    this.toasterType = type;
    this.cd.detectChanges();
    setTimeout(() => {
      this.toasterMessage = null;
      this.cd.detectChanges();
    }, 3000);
  }
}
