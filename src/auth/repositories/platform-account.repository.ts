import { Injectable } from '@nestjs/common';
import { Prisma, SocialPlatform } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type PlatformAccountRecord = Prisma.PlatformAccountGetPayload<object>;

@Injectable()
export class PlatformAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  upsertOAuthAccount(data: {
    platform: SocialPlatform;
    externalId: string;
    displayName: string;
    accessToken: string;
    refreshToken?: string;
    tokenExpiresAt?: Date;
  }): Promise<PlatformAccountRecord> {
    return this.prisma.platformAccount.upsert({
      where: {
        platform_externalId: {
          platform: data.platform,
          externalId: data.externalId,
        },
      },
      update: {
        displayName: data.displayName,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        tokenExpiresAt: data.tokenExpiresAt,
      },
      create: data,
    });
  }

  findByPlatformAndExternalId(
    platform: SocialPlatform,
    externalId: string,
  ): Promise<PlatformAccountRecord | null> {
    return this.prisma.platformAccount.findUnique({
      where: {
        platform_externalId: {
          platform,
          externalId,
        },
      },
    });
  }

  updateTokens(
    id: string,
    data: {
      accessToken: string;
      refreshToken?: string;
      tokenExpiresAt?: Date;
    },
  ): Promise<PlatformAccountRecord> {
    return this.prisma.platformAccount.update({
      where: { id },
      data: {
        accessToken: data.accessToken,
        tokenExpiresAt: data.tokenExpiresAt,
        ...(data.refreshToken ? { refreshToken: data.refreshToken } : {}),
      },
    });
  }
}
