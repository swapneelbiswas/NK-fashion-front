// this is special case for use environment type script

export interface EnvConfig {
  api_url: string;
  ws_url: string;
}

export interface Environment extends EnvConfig {
  production: boolean;
  /**
   * `true` simulates login in the browser (any password works, no tokens).
   * `false` uses the real /api/Auth endpoints with access/refresh tokens.
   */
  mock_auth: boolean;
}
