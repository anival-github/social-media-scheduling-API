import { HttpException, HttpStatus } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';

export class PlatformApiException extends HttpException {
  constructor(platform: SocialPlatform, message: string) {
    super(
      {
        statusCode: HttpStatus.BAD_GATEWAY,
        error: 'Platform API Error',
        message: `${platform}: ${message}`,
      },
      HttpStatus.BAD_GATEWAY,
    );
  }
}
