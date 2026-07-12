import { Injectable } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { GoogleOAuthClient } from '../google-oauth.client';
import {
  YoutubeOAuthConfig,
  YOUTUBE_OAUTH_SCOPE,
} from '../config/youtube-oauth.config';
import {
  IOAuthProvider,
  OAuthAccountIdentity,
  OAuthTokens,
} from '../interfaces/oauth-provider.interface';

@Injectable()
export class YoutubeOAuthProvider implements IOAuthProvider {
  readonly platform = SocialPlatform.YOUTUBE;

  constructor(
    private readonly config: YoutubeOAuthConfig,
    private readonly googleOAuth: GoogleOAuthClient,
  ) {}

  buildAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.callbackUrl,
      response_type: 'code',
      scope: YOUTUBE_OAUTH_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    return `${this.config.authorizeUrl}?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<OAuthTokens> {
    const tokens = await this.googleOAuth.exchangeCode(code);
    return this.toOAuthTokens(tokens);
  }

  async refreshAccessToken(refreshToken: string): Promise<OAuthTokens> {
    const tokens = await this.googleOAuth.refreshAccessToken(refreshToken);
    return this.toOAuthTokens(tokens);
  }

  async fetchAccountIdentity(
    accessToken: string,
  ): Promise<OAuthAccountIdentity> {
    const channel = await this.googleOAuth.getMyChannel(accessToken);
    return { externalId: channel.id, displayName: channel.title };
  }

  private toOAuthTokens(tokens: {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  }): OAuthTokens {
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresInSeconds: tokens.expires_in,
    };
  }
}
