import { BadRequestException, Injectable } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { randomBytes } from 'crypto';
import { TokenCryptoService } from '../common/crypto/token-crypto.service';
import { OAuthProviderFactory } from './factory/oauth-provider.factory';
import { PlatformAccountRepository } from './repositories/platform-account.repository';

const STATE_TTL_MS = 10 * 60 * 1000;

interface OAuthStatePayload {
  p: SocialPlatform;
  n: string;
  exp: number;
}

export interface ConnectedAccount {
  accountId: string;
  displayName: string;
  externalId: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly providerFactory: OAuthProviderFactory,
    private readonly platformAccountRepository: PlatformAccountRepository,
    private readonly tokenCrypto: TokenCryptoService,
  ) {}

  buildConnectUrl(platform: SocialPlatform): string {
    const provider = this.providerFactory.get(platform);
    const payload: OAuthStatePayload = {
      p: platform,
      n: randomBytes(16).toString('hex'),
      exp: Date.now() + STATE_TTL_MS,
    };
    const state = this.tokenCrypto.sign(JSON.stringify(payload));

    return provider.buildAuthorizeUrl(state);
  }

  async handleCallback(
    platform: SocialPlatform,
    code: string,
    state: string,
  ): Promise<ConnectedAccount> {
    this.assertValidState(state, platform);

    const provider = this.providerFactory.get(platform);
    const tokens = await provider.exchangeCode(code);
    const identity = await provider.fetchAccountIdentity(tokens.accessToken);

    const tokenExpiresAt = tokens.expiresInSeconds
      ? new Date(Date.now() + tokens.expiresInSeconds * 1000)
      : undefined;

    const account = await this.platformAccountRepository.upsertOAuthAccount({
      platform,
      externalId: identity.externalId,
      displayName: identity.displayName,
      accessToken: this.tokenCrypto.encrypt(tokens.accessToken),
      refreshToken: tokens.refreshToken
        ? this.tokenCrypto.encrypt(tokens.refreshToken)
        : undefined,
      tokenExpiresAt,
    });

    return {
      accountId: account.id,
      displayName: account.displayName,
      externalId: account.externalId,
    };
  }

  private assertValidState(state: string, platform: SocialPlatform): void {
    const payload = this.tokenCrypto.verify(state);
    if (!payload) {
      throw new BadRequestException('Invalid OAuth state');
    }

    let parsed: OAuthStatePayload;
    try {
      parsed = JSON.parse(payload) as OAuthStatePayload;
    } catch {
      throw new BadRequestException('Malformed OAuth state');
    }

    if (!parsed.exp || Date.now() > parsed.exp) {
      throw new BadRequestException(
        'OAuth state expired, please retry connect',
      );
    }

    if (parsed.p !== platform) {
      throw new BadRequestException('OAuth state platform mismatch');
    }
  }
}
