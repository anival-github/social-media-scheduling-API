import { Injectable } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import axios, { AxiosResponse } from 'axios';
import { PlatformApiException } from '../common/exceptions/platform-api.exception';
import { PlatformAuthException } from '../common/exceptions/platform-auth.exception';
import { YoutubeOAuthConfig } from './config/youtube-oauth.config';

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type: string;
}

export interface YoutubeChannel {
  id: string;
  title: string;
}

interface YoutubeChannelListResponse {
  items?: Array<{
    id: string;
    snippet?: { title?: string };
  }>;
}

/**
 * Single entry point for all Google/YouTube OAuth HTTP calls.
 * Maps transport and HTTP failures to platform exceptions so callers
 * never leak raw axios errors as 500s.
 */
@Injectable()
export class GoogleOAuthClient {
  constructor(private readonly config: YoutubeOAuthConfig) {}

  async exchangeCode(code: string): Promise<GoogleTokenResponse> {
    return this.postForm<GoogleTokenResponse>(this.config.tokenUrl, {
      code,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      redirect_uri: this.config.callbackUrl,
      grant_type: 'authorization_code',
    });
  }

  async refreshAccessToken(refreshToken: string): Promise<GoogleTokenResponse> {
    return this.postForm<GoogleTokenResponse>(this.config.tokenUrl, {
      refresh_token: refreshToken,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      grant_type: 'refresh_token',
    });
  }

  async getMyChannel(accessToken: string): Promise<YoutubeChannel> {
    const data = await this.get<YoutubeChannelListResponse>(
      this.config.channelsUrl,
      { part: 'snippet', mine: 'true' },
      accessToken,
    );

    const channel = data.items?.[0];
    if (!channel?.id) {
      throw new PlatformApiException(
        SocialPlatform.YOUTUBE,
        'No YouTube channel is associated with this Google account',
      );
    }

    return { id: channel.id, title: channel.snippet?.title ?? channel.id };
  }

  private async postForm<T>(
    url: string,
    form: Record<string, string>,
  ): Promise<T> {
    const response = await this.send<T>(() =>
      axios.post<T>(url, new URLSearchParams(form).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        validateStatus: () => true,
      }),
    );

    return response;
  }

  private async get<T>(
    url: string,
    params: Record<string, string>,
    accessToken: string,
  ): Promise<T> {
    return this.send<T>(() =>
      axios.get<T>(url, {
        params,
        headers: { Authorization: `Bearer ${accessToken}` },
        validateStatus: () => true,
      }),
    );
  }

  private async send<T>(call: () => Promise<AxiosResponse<T>>): Promise<T> {
    let response: AxiosResponse<T>;

    try {
      response = await call();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown error';
      throw new PlatformApiException(
        SocialPlatform.YOUTUBE,
        `Network error contacting Google: ${detail}`,
      );
    }

    if (response.status >= 200 && response.status < 300) {
      return response.data;
    }

    if (response.status === 401 || response.status === 403) {
      throw new PlatformAuthException(
        SocialPlatform.YOUTUBE,
        'Google rejected the credentials. Reconnect the account.',
      );
    }

    throw new PlatformApiException(
      SocialPlatform.YOUTUBE,
      this.extractErrorMessage(response.data, response.status),
    );
  }

  private extractErrorMessage(data: unknown, status: number): string {
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>;
      if (typeof record.error_description === 'string') {
        return record.error_description;
      }
      const error = record.error as
        Record<string, unknown> | string | undefined;
      if (typeof error === 'string') {
        return error;
      }
      if (error && typeof error.message === 'string') {
        return error.message;
      }
    }

    return `Google request failed with status ${status}`;
  }
}
