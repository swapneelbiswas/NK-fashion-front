// this is special case for use environment type script

export interface EnvConfig {
  api_url: string;
  ws_url: string;
}

export interface Environment extends EnvConfig {
  production: boolean;
  /**
   * `true` logs in with the demo accounts in /assets/data/users.json (no tokens).
   * `false` uses the real /api/Auth endpoints with access/refresh tokens.
   */
  mock_auth: boolean;
  /**
   * `true` lets the POS sell demo products from /assets/data/pos.json when the
   * API has none, and lets the shop take demo orders that only this browser
   * keeps. Keep it `false` where real sales are made.
   */
  mock_data: boolean;
}
