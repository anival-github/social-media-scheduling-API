import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { ParsePlatformPipe } from './pipes/parse-platform.pipe';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get(':platform/connect')
  connect(
    @Param('platform', ParsePlatformPipe) platform: SocialPlatform,
    @Res() res: Response,
  ): void {
    const url = this.authService.buildConnectUrl(platform);
    res.redirect(url);
  }

  @Get(':platform/callback')
  async callback(
    @Param('platform', ParsePlatformPipe) platform: SocialPlatform,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    if (error) {
      throw new BadRequestException(`${platform} OAuth denied: ${error}`);
    }

    if (!code || !state) {
      throw new BadRequestException('Missing OAuth code or state');
    }

    const result = await this.authService.handleCallback(platform, code, state);
    res.status(200).json({
      message: `${platform} account connected successfully`,
      data: result,
    });
  }
}
