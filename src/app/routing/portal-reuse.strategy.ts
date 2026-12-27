import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/**
 * Keeps a portal page alive when moving between routes that show the same
 * component, so switching tabs from the sidebar doesn't lose its state (such
 * as the open sale in the POS).
 */
@Injectable({ providedIn: 'root' })
export class PortalReuseStrategy extends BaseRouteReuseStrategy {
  /**
   * @param future The route being opened.
   * @param current The route being left.
   * @returns `true` if the current page can be kept.
   */
  public override shouldReuseRoute(
    future: ActivatedRouteSnapshot,
    current: ActivatedRouteSnapshot,
  ): boolean {
    return (
      super.shouldReuseRoute(future, current) ||
      (!!future.component && future.component === current.component)
    );
  }
}
