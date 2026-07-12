import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialPlatform } from '@prisma/client';

export const YOUTUBE_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/youtube.force-ssl';

@Injectable()
export class YoutubeOAuthConfig {
  constructor(private readonly config: ConfigService) {}

  get clientId(): string {
    return this.require('GOOGLE_CLIENT_ID');
  }

  get clientSecret(): string {
    return this.require('GOOGLE_CLIENT_SECRET');
  }

  get callbackUrl(): string {
    const base = this.config
      .get<string>('OAUTH_CALLBACK_BASE_URL', 'http://localhost:3000')
      .replace(/\/$/, '');

    return `${base}/api/v1/auth/youtube/callback`;
  }

  get tokenUrl(): string {
    return 'https://oauth2.googleapis.com/token';
  }

  get authorizeUrl(): string {
    return 'https://accounts.google.com/o/oauth2/v2/auth';
  }

  get channelsUrl(): string {
    return 'https://www.googleapis.com/youtube/v3/channels';
  }

  get platform(): SocialPlatform {
    return SocialPlatform.YOUTUBE;
  }

  private require(key: string): string {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new Error(`${key} is required for YouTube OAuth`);
    }

    return value;
  }
}
