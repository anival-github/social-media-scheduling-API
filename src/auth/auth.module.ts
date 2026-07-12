import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleOAuthClient } from './google-oauth.client';
import { PlatformTokenService } from './platform-token.service';
import { YoutubeOAuthConfig } from './config/youtube-oauth.config';
import { YoutubeOAuthProvider } from './providers/youtube-oauth.provider';
import { OAuthProviderFactory } from './factory/oauth-provider.factory';
import { PlatformAccountRepository } from './repositories/platform-account.repository';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    GoogleOAuthClient,
    YoutubeOAuthConfig,
    YoutubeOAuthProvider,
    OAuthProviderFactory,
    PlatformTokenService,
    PlatformAccountRepository,
  ],
  exports: [PlatformAccountRepository, PlatformTokenService],
})
export class AuthModule {}
