import { Component, Input, Output, EventEmitter } from '@angular/core';
import { Router } from '@angular/router';
import { AppRoutes } from '@utils/constants';
import { SESSION_EXPIRED_CODE } from '@utils/global/global-service';

/**
 *
 */
@Component({
  selector: 'app-error-card',
  imports: [],
  templateUrl: './error-card.html',
  styleUrl: './error-card.scss',
})
export class ErrorCard {
  @Input() errorCode!: string;
  @Input() message!: string;

  // Event to notify parent that OK was pressed
  @Output() ok = new EventEmitter<void>();

  redirectUrl: string = AppRoutes.LANDING;

  constructor(private router: Router) {}

  /**
   * Dismisses the card and returns to the landing page. The session-expired
   * card is already shown over the login page, so it stays there.
   */
  onOk(): void {
    this.ok.emit();
    if (this.errorCode === SESSION_EXPIRED_CODE) return;
    this.router.navigate([this.redirectUrl]);
  }
}
