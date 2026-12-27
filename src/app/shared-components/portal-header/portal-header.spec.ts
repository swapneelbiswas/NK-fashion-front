import { AuthStateService } from '@services/auth/auth-state';
import { PortalHeader } from '@shared-components/portal-header/portal-header';

describe('PortalHeader', () => {
  it('shows the logged-in user', () => {
    const authState: AuthStateService = new AuthStateService();
    const header: PortalHeader = new PortalHeader(authState);
    header.roleLabel = 'Store Manager';
    expect(header.userName).toBe('Store Manager');

    authState.set({ role: 'manager', user_name: 'Anik Kumar Sen', allowedPages: [], allowedActions: [] });
    expect(header.userName).toBe('Anik Kumar Sen');
    expect(header.initials).toBe('AS');
  });
});
