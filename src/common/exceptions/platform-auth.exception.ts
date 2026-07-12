import { HttpException, HttpStatus } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';

export class PlatformAuthException extends HttpException {
  constructor(platform: SocialPlatform, message: string) {
    super(
      {
        statusCode: HttpStatus.UNAUTHORIZED,
        error: 'Platform Authentication Error',
        message: `${platform}: ${message}`,
      },
      HttpStatus.UNAUTHORIZED,
    );
  }
}
