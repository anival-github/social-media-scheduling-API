import { Injectable, Logger } from '@nestjs/common';
import { PlatformAccount } from '@prisma/client';
import { TokenCryptoService } from '../common/crypto/token-crypto.service';
import { OAuthProviderFactory } from './factory/oauth-provider.factory';
import { PlatformAccountRepository } from './repositories/platform-account.repository';

const EXPIRY_BUFFER_MS = 60_000;

/**
 * Resolves a usable (decrypted, non-expired) access token for a platform
 * account, transparently refreshing OAuth tokens when possible.
 */
@Injectable()
export class PlatformTokenService {
  private readonly logger = new Logger(PlatformTokenService.name);

  constructor(
    private readonly tokenCrypto: TokenCryptoService,
    private readonly platformAccountRepository: PlatformAccountRepository,
    private readonly providerFactory: OAuthProviderFactory,
  ) {}

  async getValidAccessToken(account: PlatformAccount): Promise<string> {
    const currentToken = this.tokenCrypto.decryptIfNeeded(account.accessToken);

    if (!this.needsRefresh(account)) {
      return currentToken;
    }

    if (!this.providerFactory.isSupported(account.platform)) {
      // No refresh strategy for this platform yet; use the stored token.
      return currentToken;
    }

    return this.refresh(account);
  }

  private needsRefresh(account: PlatformAccount): boolean {
    if (!account.refreshToken || !account.tokenExpiresAt) {
      return false;
    }

    return account.tokenExpiresAt.getTime() <= Date.now() + EXPIRY_BUFFER_MS;
  }

  private async refresh(account: PlatformAccount): Promise<string> {
    if (!account.refreshToken) {
      return this.tokenCrypto.decryptIfNeeded(account.accessToken);
    }

    this.logger.log(
      `Refreshing ${account.platform} token for account ${account.id}`,
    );

    const provider = this.providerFactory.get(account.platform);
    const refreshToken = this.tokenCrypto.decryptIfNeeded(account.refreshToken);
    const refreshed = await provider.refreshAccessToken(refreshToken);

    const tokenExpiresAt = refreshed.expiresInSeconds
      ? new Date(Date.now() + refreshed.expiresInSeconds * 1000)
      : undefined;

    await this.platformAccountRepository.updateTokens(account.id, {
      accessToken: this.tokenCrypto.encrypt(refreshed.accessToken),
      refreshToken: refreshed.refreshToken
        ? this.tokenCrypto.encrypt(refreshed.refreshToken)
        : undefined,
      tokenExpiresAt,
    });

    return refreshed.accessToken;
  }
}
