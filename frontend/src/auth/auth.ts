import { ErrorResponse, UserManager, WebStorageStateStore } from 'oidc-client-ts';

import { whileBusy } from '../update/busy';

/** Written at deployment time, never committed. */
export interface AppConfig {
  loginUrl: string;
  clientId: string;
}

export interface Auth {
  /** Finishes a sign-in in progress, or reopens the saved session. */
  restore(): Promise<boolean>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Null when the session is over. Throws when the network is unavailable. */
  getAccessToken(): Promise<string | null>;
  /** Forgets the session on this device. */
  forget(): Promise<void>;
}

export async function loadConfig(): Promise<AppConfig> {
  const response = await fetch('/config.json');
  if (!response.ok) throw new Error(`config.json: ${String(response.status)}`);
  return (await response.json()) as AppConfig;
}

export function createAuth({ loginUrl, clientId }: AppConfig): Auth {
  const appUrl = `${window.location.origin}/`;
  const manager = new UserManager({
    authority: loginUrl,
    client_id: clientId,
    redirect_uri: appUrl,
    response_type: 'code',
    scope: 'openid',
    metadata: {
      issuer: loginUrl,
      authorization_endpoint: `${loginUrl}/oauth2/authorize`,
      token_endpoint: `${loginUrl}/oauth2/token`,
      revocation_endpoint: `${loginUrl}/oauth2/revoke`,
    },
    extraQueryParams: { lang: 'fr' },
    // The session must survive closing the application for 30 days.
    userStore: new WebStorageStateStore({ store: window.localStorage }),
    revokeTokenTypes: ['refresh_token'],
    automaticSilentRenew: false,
  });

  let renewal: Promise<string | null> | undefined;

  async function renew(): Promise<string | null> {
    try {
      const user = await whileBusy(manager.signinSilent());
      return user?.access_token ?? null;
    } catch (error) {
      // Refused by the server: the session is over. Anything else is temporary.
      if (!(error instanceof ErrorResponse)) throw error;
      await manager.removeUser();
      return null;
    }
  }

  return {
    async restore() {
      const params = new URLSearchParams(window.location.search);
      if (params.has('state') && (params.has('code') || params.has('error'))) {
        try {
          // The code of a sign-in only works once.
          const user = await whileBusy(manager.signinCallback());
          const path = typeof user?.state === 'string' ? user.state : '/';
          window.history.replaceState(null, '', path);
        } catch {
          // Refused, or an old link opened again: fall back to the saved session.
          window.history.replaceState(null, '', '/');
        }
      }
      return (await manager.getUser()) !== null;
    },
    async signIn() {
      await manager.signinRedirect({ state: window.location.pathname });
    },
    async signOut() {
      // Without network, the token cannot be revoked but is still forgotten here.
      await manager.revokeTokens().catch(() => undefined);
      await manager.removeUser();
      const query = new URLSearchParams({ client_id: clientId, logout_uri: appUrl });
      window.location.assign(`${loginUrl}/logout?${query.toString()}`);
    },
    async getAccessToken() {
      const user = await manager.getUser();
      if (!user) return null;
      if (!user.expired) return user.access_token;
      renewal ??= renew().finally(() => {
        renewal = undefined;
      });
      return renewal;
    },
    async forget() {
      await manager.removeUser();
    },
  };
}

/** Used by the development server only: it is not a valid return address for sign-in. */
export function createDevAuth(): Auth {
  let signedIn = true;
  return {
    restore: () => Promise.resolve(signedIn),
    signIn: () => {
      signedIn = true;
      window.location.reload();
      return Promise.resolve();
    },
    signOut: () => {
      signedIn = false;
      return Promise.resolve();
    },
    getAccessToken: () => Promise.resolve(signedIn ? 'dev' : null),
    forget: () => Promise.resolve(),
  };
}
