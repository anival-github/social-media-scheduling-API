import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { YoutubeOAuthConfig } from './config/youtube-oauth.config';
import { PlatformAccountRepository } from './repositories/platform-account.repository';

@Module({
  controllers: [AuthController],
  providers: [AuthService, YoutubeOAuthConfig, PlatformAccountRepository],
  exports: [PlatformAccountRepository],
})
export class AuthModule {}
