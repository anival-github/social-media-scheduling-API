import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { SocialPlatform } from '@prisma/client';
import { TokenCryptoService } from '../common/crypto/token-crypto.service';
import { OAuthProviderFactory } from './factory/oauth-provider.factory';
import { PlatformAccountRepository } from './repositories/platform-account.repository';
import { AuthService } from './auth.service';

const TEST_KEY = 'b'.repeat(64);

describe('AuthService', () => {
  let service: AuthService;

  const platformAccountRepository = {
    upsertOAuthAccount: jest.fn(),
  };

  const provider = {
    platform: SocialPlatform.YOUTUBE,
    buildAuthorizeUrl: jest.fn(
      (state: string) =>
        `https://accounts.google.com/o/oauth2/v2/auth?client_id=client-id&scope=youtube.force-ssl&state=${encodeURIComponent(
          state,
        )}`,
    ),
    exchangeCode: jest.fn(),
    refreshAccessToken: jest.fn(),
    fetchAccountIdentity: jest.fn(),
  };

  const providerFactory = {
    get: jest.fn(() => provider),
    isSupported: jest.fn(() => true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [
            () => ({
              TOKEN_ENCRYPTION_KEY: TEST_KEY,
            }),
          ],
        }),
      ],
      providers: [
        AuthService,
        TokenCryptoService,
        { provide: OAuthProviderFactory, useValue: providerFactory },
        {
          provide: PlatformAccountRepository,
          useValue: platformAccountRepository,
        },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('builds a platform OAuth connect URL', () => {
    const url = service.buildConnectUrl(SocialPlatform.YOUTUBE);

    expect(url).toContain('accounts.google.com/o/oauth2/v2/auth');
    expect(url).toContain('state=');
    expect(providerFactory.get).toHaveBeenCalledWith(SocialPlatform.YOUTUBE);
  });

  it('rejects an invalid OAuth state on callback', async () => {
    await expect(
      service.handleCallback(
        SocialPlatform.YOUTUBE,
        'code',
        'not-a-valid-state',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(provider.exchangeCode).not.toHaveBeenCalled();
  });

  it('rejects a state minted for a different platform', async () => {
    const url = service.buildConnectUrl(SocialPlatform.YOUTUBE);
    const state = new URL(url).searchParams.get('state')!;

    await expect(
      service.handleCallback(SocialPlatform.INSTAGRAM, 'code', state),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exchanges code and persists the connected account', async () => {
    const url = service.buildConnectUrl(SocialPlatform.YOUTUBE);
    const state = new URL(url).searchParams.get('state')!;

    provider.exchangeCode.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresInSeconds: 3600,
    });
    provider.fetchAccountIdentity.mockResolvedValue({
      externalId: 'UC123',
      displayName: 'V A',
    });
    platformAccountRepository.upsertOAuthAccount.mockResolvedValue({
      id: 'account-uuid',
      displayName: 'V A',
      externalId: 'UC123',
    });

    const result = await service.handleCallback(
      SocialPlatform.YOUTUBE,
      'code',
      state,
    );

    expect(result).toEqual({
      accountId: 'account-uuid',
      displayName: 'V A',
      externalId: 'UC123',
    });
    expect(provider.exchangeCode).toHaveBeenCalledWith('code');
  });
});
