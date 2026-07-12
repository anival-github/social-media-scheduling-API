import { Injectable, NotFoundException } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { IOAuthProvider } from '../interfaces/oauth-provider.interface';
import { YoutubeOAuthProvider } from '../providers/youtube-oauth.provider';

@Injectable()
export class OAuthProviderFactory {
  private readonly providers: Map<SocialPlatform, IOAuthProvider>;

  constructor(youtube: YoutubeOAuthProvider) {
    this.providers = new Map<SocialPlatform, IOAuthProvider>([
      [SocialPlatform.YOUTUBE, youtube],
    ]);
  }

  get(platform: SocialPlatform): IOAuthProvider {
    const provider = this.providers.get(platform);
    if (!provider) {
      throw new NotFoundException(
        `OAuth is not configured for platform ${platform}`,
      );
    }

    return provider;
  }

  isSupported(platform: SocialPlatform): boolean {
    return this.providers.has(platform);
  }
}
