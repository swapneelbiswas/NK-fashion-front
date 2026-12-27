import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { DemoUser, DemoUserFile } from '@models/demo-user.model';

/**
 * Checks demo accounts from a JSON file while the backend can't do it.
 * The file is public, so this is for development and demos, not security.
 */
@Injectable({ providedIn: 'root' })
export class DemoUserService {
  private readonly usersPath: string = '/assets/data/users.json';

  constructor(private readonly http: HttpClient) {}

  /**
   * Finds the account for a user ID and password.
   *
   * @param userId User ID, in any case.
   * @param password Password.
   * @returns Observable emitting the account, or `null` if they don't match.
   */
  public login(userId: string, password: string): Observable<DemoUser | null> {
    const id: string = userId.trim().toLowerCase();
    return this.find(
      (user: DemoUser): boolean => user.user_id.toLowerCase() === id && user.password === password,
    );
  }

  /**
   * Finds the manager or admin that a refund PIN belongs to.
   *
   * @param pin The PIN that was entered.
   * @returns Observable emitting the account, or `null` if the PIN is wrong.
   */
  public findByPin(pin: string): Observable<DemoUser | null> {
    return this.find(
      (user: DemoUser): boolean =>
        !!user.pin && user.pin === pin && (user.role === 'manager' || user.role === 'admin'),
    );
  }

  /**
   * Loads the accounts and returns the first match.
   *
   * @param matches Test for an account.
   * @returns Observable emitting the account or `null`.
   */
  private find(matches: (user: DemoUser) => boolean): Observable<DemoUser | null> {
    return this.http
      .get<DemoUserFile>(this.usersPath)
      .pipe(map((file: DemoUserFile): DemoUser | null => file.users.find(matches) ?? null));
  }
}
