import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';

@Injectable()
export class ParsePlatformPipe implements PipeTransform<
  string,
  SocialPlatform
> {
  transform(value: string): SocialPlatform {
    const normalized = value?.toUpperCase();

    if (
      !normalized ||
      !Object.values(SocialPlatform).includes(normalized as SocialPlatform)
    ) {
      throw new BadRequestException(`Unknown platform: ${value}`);
    }

    return normalized as SocialPlatform;
  }
}
