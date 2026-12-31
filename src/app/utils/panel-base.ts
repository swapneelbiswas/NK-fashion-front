import { ChangeDetectorRef, Directive, OnDestroy } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { apiErrorMessage } from '@utils/api-error';

/**
 * Loading, saving and error handling shared by the panels of the portal pages.
 */
@Directive()
export abstract class PanelBase implements OnDestroy {
  /** True while the panel's data loads. */
  public loading: boolean = false;
  /** True while a change is being saved. */
  public saving: boolean = false;
  public error: string | null = null;
  public message: string | null = null;

  private request?: Subscription;
  private isDestroyed: boolean = false;

  constructor(private readonly changes: ChangeDetectorRef) {}

  /**
   * Stops loading. A change that is being saved still finishes.
   */
  public ngOnDestroy(): void {
    this.isDestroyed = true;
    this.request?.unsubscribe();
  }

  /**
   * Loads data. A newer call replaces an older one, so late answers don't
   * overwrite newer ones.
   *
   * @param source The request.
   * @param use Receives the data.
   */
  protected load<T>(source: Observable<T>, use: (data: T) => void): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.error = null;
    this.request = source.subscribe({
      next: (data: T): void => {
        this.loading = false;
        use(data);
        this.refresh();
      },
      error: (err: unknown): void => {
        this.loading = false;
        this.fail(err, 'The data could not be loaded. Please try again.');
      },
    });
  }

  /**
   * Saves a change, unless another one is still being saved.
   *
   * @param source The request.
   * @param message Shown when it worked.
   * @param done Runs when it worked.
   */
  protected save<T>(source: Observable<T>, message: string, done: (data: T) => void): void {
    if (this.saving) return;
    this.saving = true;
    this.error = null;
    this.message = null;
    source.subscribe({
      next: (data: T): void => {
        this.saving = false;
        this.message = message;
        if (!this.isDestroyed) done(data);
        this.refresh();
      },
      error: (err: unknown): void => {
        this.saving = false;
        this.fail(err, 'The change could not be saved. Please try again.');
      },
    });
  }

  /**
   * Shows an error.
   *
   * @param err The error.
   * @param fallback Shown when the API gives no reason.
   */
  private fail(err: unknown, fallback: string): void {
    console.error(`[${this.constructor.name}]`, err);
    this.error = apiErrorMessage(err, fallback);
    this.refresh();
  }

  /**
   * Updates the view if it still exists.
   */
  private refresh(): void {
    if (!this.isDestroyed) this.changes.detectChanges();
  }
}
