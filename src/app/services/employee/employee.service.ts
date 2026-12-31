import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AcceptInvitationRequest,
  CreateEmployeeRequest,
  EmployeeResponse,
  EmployeeRole,
} from '@models/nk-fashion.model';

/** Employee accounts. Only a SuperAdmin may change roles and status. */
@Injectable({ providedIn: 'root' })
export class EmployeeService {
  private readonly apiUrl: string = '/api/admin/users';

  constructor(private readonly http: HttpClient) {}

  /**
   * Lists the employees.
   *
   * @returns Observable emitting the employees.
   */
  public getEmployees(): Observable<EmployeeResponse[]> {
    return this.http.get<EmployeeResponse[]>(`${this.apiUrl}`, { withCredentials: true });
  }

  /**
   * Creates an employee and emails an invitation.
   *
   * @param payload The data to send.
   * @returns Observable emitting the API's confirmation.
   */
  public inviteEmployee(payload: CreateEmployeeRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.apiUrl}`, payload, { withCredentials: true });
  }

  /**
   * Changes an employee's role.
   *
   * @param id Record identifier.
   * @param role The new role.
   * @returns Observable emitting the API's confirmation.
   */
  public updateRole(id: string, role: EmployeeRole): Observable<unknown> {
    return this.http.put<unknown>(`${this.apiUrl}/${id}/role`, { role }, { withCredentials: true });
  }

  /**
   * Blocks or unblocks an employee.
   *
   * @param id Record identifier.
   * @param isActive Whether it is active.
   * @returns Observable emitting the API's confirmation.
   */
  public updateStatus(id: string, isActive: boolean): Observable<unknown> {
    return this.http.put<unknown>(`${this.apiUrl}/${id}/status`, { isActive }, { withCredentials: true });
  }

  /**
   * Sets the password of an invited employee.
   *
   * @param payload The data to send.
   * @returns Observable emitting the API's confirmation.
   */
  public acceptInvitation(payload: AcceptInvitationRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.apiUrl}/accept-invitation`, payload, { withCredentials: true });
  }
}
