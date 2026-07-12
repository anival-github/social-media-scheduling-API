import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import axios from 'axios';
import { TokenCryptoService } from '../common/crypto/token-crypto.service';
import {
  YoutubeOAuthConfig,
  YOUTUBE_OAUTH_SCOPE,
} from './config/youtube-oauth.config';
import { PlatformAccountRepository } from './repositories/platform-account.repository';

interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type: string;
}

interface YoutubeChannelListResponse {
  items?: Array<{
    id: string;
    snippet?: {
      title?: string;
    };
  }>;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly youtubeOAuth: YoutubeOAuthConfig,
    private readonly platformAccountRepository: PlatformAccountRepository,
    private readonly tokenCrypto: TokenCryptoService,
  ) {}

  buildYoutubeConnectUrl(): string {
    const state = this.tokenCrypto.signState(randomBytes(16).toString('hex'));
    const params = new URLSearchParams({
      client_id: this.youtubeOAuth.clientId,
      redirect_uri: this.youtubeOAuth.callbackUrl,
      response_type: 'code',
      scope: YOUTUBE_OAUTH_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    return `${this.youtubeOAuth.authorizeUrl}?${params.toString()}`;
  }

  async handleYoutubeCallback(
    code: string,
    state: string,
  ): Promise<{ accountId: string; displayName: string; channelId: string }> {
    if (!this.tokenCrypto.verifyState(state)) {
      throw new Error('Invalid OAuth state');
    }

    const tokenResponse = await axios.post<GoogleTokenResponse>(
      this.youtubeOAuth.tokenUrl,
      new URLSearchParams({
        code,
        client_id: this.youtubeOAuth.clientId,
        client_secret: this.youtubeOAuth.clientSecret,
        redirect_uri: this.youtubeOAuth.callbackUrl,
        grant_type: 'authorization_code',
      }).toString(),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        validateStatus: () => true,
      },
    );

    if (tokenResponse.status >= 400) {
      this.logger.error(
        `YouTube token exchange failed: ${JSON.stringify(tokenResponse.data)}`,
      );
      throw new Error('Failed to exchange authorization code');
    }

    const channelResponse = await axios.get<YoutubeChannelListResponse>(
      this.youtubeOAuth.channelsUrl,
      {
        params: { part: 'snippet', mine: true },
        headers: {
          Authorization: `Bearer ${tokenResponse.data.access_token}`,
        },
        validateStatus: () => true,
      },
    );

    if (channelResponse.status >= 400) {
      this.logger.error(
        `YouTube channel lookup failed: ${JSON.stringify(channelResponse.data)}`,
      );
      throw new Error('Failed to fetch YouTube channel');
    }

    const channel = channelResponse.data.items?.[0];
    if (!channel?.id) {
      throw new Error('No YouTube channel found for this Google account');
    }

    const tokenExpiresAt = tokenResponse.data.expires_in
      ? new Date(Date.now() + tokenResponse.data.expires_in * 1000)
      : undefined;

    const account = await this.platformAccountRepository.upsertOAuthAccount({
      platform: this.youtubeOAuth.platform,
      externalId: channel.id,
      displayName: channel.snippet?.title ?? channel.id,
      accessToken: this.tokenCrypto.encrypt(tokenResponse.data.access_token),
      refreshToken: tokenResponse.data.refresh_token
        ? this.tokenCrypto.encrypt(tokenResponse.data.refresh_token)
        : undefined,
      tokenExpiresAt,
    });

    return {
      accountId: account.id,
      displayName: account.displayName,
      channelId: account.externalId,
    };
  }
}
