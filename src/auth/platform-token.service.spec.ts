import { Test, TestingModule } from '@nestjs/testing';
import { PlatformAccount, SocialPlatform } from '@prisma/client';
import { TokenCryptoService } from '../common/crypto/token-crypto.service';
import { OAuthProviderFactory } from './factory/oauth-provider.factory';
import { PlatformTokenService } from './platform-token.service';
import { PlatformAccountRepository } from './repositories/platform-account.repository';

function buildAccount(overrides: Partial<PlatformAccount>): PlatformAccount {
  return {
    id: 'account-uuid',
    platform: SocialPlatform.YOUTUBE,
    externalId: 'UC123',
    displayName: 'V A',
    accessToken: 'plain-access',
    refreshToken: 'plain-refresh',
    tokenExpiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('PlatformTokenService', () => {
  let service: PlatformTokenService;

  const tokenCrypto = {
    decryptIfNeeded: jest.fn((v: string) => v),
    encrypt: jest.fn((v: string) => `enc:${v}`),
  };
  const platformAccountRepository = { updateTokens: jest.fn() };
  const provider = { refreshAccessToken: jest.fn() };
  const providerFactory = {
    get: jest.fn(() => provider),
    isSupported: jest.fn(() => true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlatformTokenService,
        { provide: TokenCryptoService, useValue: tokenCrypto },
        {
          provide: PlatformAccountRepository,
          useValue: platformAccountRepository,
        },
        { provide: OAuthProviderFactory, useValue: providerFactory },
      ],
    }).compile();

    service = module.get(PlatformTokenService);
  });

  it('returns the current token when it is still valid', async () => {
    const account = buildAccount({});

    const token = await service.getValidAccessToken(account);

    expect(token).toBe('plain-access');
    expect(provider.refreshAccessToken).not.toHaveBeenCalled();
  });

  it('refreshes an expired token and persists it', async () => {
    const account = buildAccount({
      tokenExpiresAt: new Date(Date.now() - 1000),
    });
    provider.refreshAccessToken.mockResolvedValue({
      accessToken: 'new-access',
      expiresInSeconds: 3600,
    });

    const token = await service.getValidAccessToken(account);

    expect(token).toBe('new-access');
    expect(provider.refreshAccessToken).toHaveBeenCalledWith('plain-refresh');
    expect(platformAccountRepository.updateTokens).toHaveBeenCalledWith(
      'account-uuid',
      expect.objectContaining({ accessToken: 'enc:new-access' }),
    );
  });

  it('does not refresh when no refresh token is stored', async () => {
    const account = buildAccount({
      refreshToken: null,
      tokenExpiresAt: new Date(Date.now() - 1000),
    });

    const token = await service.getValidAccessToken(account);

    expect(token).toBe('plain-access');
    expect(provider.refreshAccessToken).not.toHaveBeenCalled();
  });
});
