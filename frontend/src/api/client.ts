import type { Auth } from '../auth/auth';

export type ApiErrorKind = 'offline' | 'signed-out' | 'too-many-requests' | 'server';

const MESSAGES: Record<ApiErrorKind, string> = {
  offline: 'Pas de connexion. Vérifiez votre réseau, puis réessayez.',
  'signed-out': 'Votre session a expiré. Connectez-vous de nouveau.',
  'too-many-requests': 'Trop de demandes à la fois. Patientez quelques secondes, puis réessayez.',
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
}

export function createApiClient(auth: Auth, onSignedOut: () => void): ApiClient {
  async function signedOut(): Promise<never> {
    await auth.forget();
    onSignedOut();
    throw new ApiError('signed-out');
  }

  return {
    async get(path) {
      let response: Response;
      try {
        const token = await auth.getAccessToken();
        if (!token) return await signedOut();
        response = await fetch(path, { headers: { authorization: `Bearer ${token}` } });
      } catch (error) {
        throw error instanceof ApiError ? error : new ApiError('offline');
      }
      if (response.status === 401) return signedOut();
      if (response.status === 429) throw new ApiError('too-many-requests');
      if (!response.ok) throw new ApiError('server');
      return response.json();
    },
  };
}
