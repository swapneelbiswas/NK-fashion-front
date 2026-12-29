import { Component, Input } from '@angular/core';
import { AuthStateService } from '@services/auth/auth-state';

/**
 * Header of the admin, manager, cashier and customer pages. Shows the page
 * title and who is logged in. Text goes in the default slot and buttons in
 * the `actions` slot.
 */
@Component({
  selector: 'app-portal-header',
  standalone: true,
  templateUrl: './portal-header.html',
  styleUrl: './portal-header.scss',
})
export class PortalHeader {
  /** Page title. */
  @Input({ required: true }) public heading!: string;
  /** Shown under the user's name. */
  @Input({ required: true }) public roleLabel!: string;

  constructor(private readonly authState: AuthStateService) {}

  /**
   * Name of the logged-in user.
   *
   * @returns The name, or the role if there is none.
   */
  public get userName(): string {
    return this.authState.get()?.user_name || this.roleLabel;
  }

  /**
   * Initials for the avatar.
   *
   * @returns The first letters of the first and last name.
   */
  public get initials(): string {
    const names: string[] = this.userName.trim().split(/\s+/);
    const last: string = names.length > 1 ? names[names.length - 1].charAt(0) : String();
    return (names[0].charAt(0) + last).toUpperCase();
  }
}
