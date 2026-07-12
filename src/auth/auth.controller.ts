import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from './auth.service';

@Controller('auth/youtube')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('connect')
  connect(@Res() res: Response): void {
    const url = this.authService.buildYoutubeConnectUrl();
    res.redirect(url);
  }

  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    if (error) {
      throw new BadRequestException(`YouTube OAuth denied: ${error}`);
    }

    if (!code || !state) {
      throw new BadRequestException('Missing OAuth code or state');
    }

    const result = await this.authService.handleYoutubeCallback(code, state);
    res.status(200).json({
      message: 'YouTube account connected successfully',
      data: result,
    });
  }
}
