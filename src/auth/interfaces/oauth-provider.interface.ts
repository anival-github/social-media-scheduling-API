import { SocialPlatform } from '@prisma/client';

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
}

export interface OAuthAccountIdentity {
  externalId: string;
  displayName: string;
}

/**
 * Contract every platform OAuth integration implements. Mirrors the
 * comment adapter pattern: the auth flow stays platform-agnostic and a
 * factory resolves the concrete provider by platform.
 */
export interface IOAuthProvider {
  readonly platform: SocialPlatform;

  /** Builds the platform authorize URL for the given signed state. */
  buildAuthorizeUrl(state: string): string;

  /** Exchanges an authorization code for tokens. */
  exchangeCode(code: string): Promise<OAuthTokens>;

  /** Exchanges a refresh token for a fresh access token. */
  refreshAccessToken(refreshToken: string): Promise<OAuthTokens>;

  /** Resolves the connected account's stable identity on the platform. */
  fetchAccountIdentity(accessToken: string): Promise<OAuthAccountIdentity>;
}
