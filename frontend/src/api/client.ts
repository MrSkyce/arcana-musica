import type { Auth } from '../auth/auth';
import { whileBusy } from '../update/busy';

export type ApiErrorKind =
  'offline' | 'signed-out' | 'too-many-requests' | 'not-found' | 'invalid' | 'source' | 'server';

const MESSAGES: Record<ApiErrorKind, string> = {
  offline: 'Pas de connexion. Vérifiez votre réseau, puis réessayez.',
  'signed-out': 'Votre session a expiré. Connectez-vous de nouveau.',
  'too-many-requests': 'Trop de demandes à la fois. Patientez quelques secondes, puis réessayez.',
  'not-found': 'Cet élément est introuvable.',
  invalid: 'Cette saisie n’est pas acceptée. Vérifiez-la, puis réessayez.',
  source: 'La source musicale ne répond pas. Réessayez dans quelques minutes.',
  server: 'Le service ne répond pas correctement. Réessayez dans quelques minutes.',
};

export class ApiError extends Error {
  readonly kind: ApiErrorKind;

  constructor(kind: ApiErrorKind) {
    super(MESSAGES[kind]);
    this.name = 'ApiError';
    this.kind = kind;
  }
}

export interface ApiClient {
  get(path: string): Promise<unknown>;
  post(path: string, body?: unknown): Promise<unknown>;
  put(path: string, body: unknown): Promise<unknown>;
  patch(path: string, body: unknown): Promise<unknown>;
  delete(path: string): Promise<unknown>;
}

export function createApiClient(auth: Auth, onSignedOut: () => void): ApiClient {
  async function signedOut(): Promise<never> {
    await auth.forget();
    onSignedOut();
    throw new ApiError('signed-out');
  }

  async function send(path: string, init: RequestInit = {}): Promise<unknown> {
    let response: Response;
    try {
      const token = await auth.getAccessToken();
      if (!token) return await signedOut();
      response = await fetch(path, {
        ...init,
        headers: { ...init.headers, authorization: `Bearer ${token}` },
      });
    } catch (error) {
      throw error instanceof ApiError ? error : new ApiError('offline');
    }
    if (response.status === 401) return signedOut();
    if (response.status === 429) throw new ApiError('too-many-requests');
    if (response.status === 400) throw new ApiError('invalid');
    if (response.status === 404) throw new ApiError('not-found');
    if (response.status === 502) throw new ApiError('source');
    if (!response.ok) throw new ApiError('server');
    return response.json();
  }

  const sendJson = (method: string, path: string, body: unknown) =>
    whileBusy(
      send(path, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );

  return {
    get: (path) => send(path),
    post: (path, body = {}) => sendJson('POST', path, body),
    put: (path, body) => sendJson('PUT', path, body),
    patch: (path, body) => sendJson('PATCH', path, body),
    delete: (path) => whileBusy(send(path, { method: 'DELETE' })),
  };
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : MESSAGES.server;
}
