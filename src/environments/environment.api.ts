import { Environment } from '@utils/environment.model';

/**
 * Local build that uses the real NK Fashion API: real accounts and no demo
 * data. Start it with `npm run start:api` while the backend runs.
 */
export const environment: Environment = {
  production: false,
  mock_auth: false,
  mock_data: false,
  api_url: 'http://localhost:4200/api',
  ws_url: 'http://localhost:4200/',
};
