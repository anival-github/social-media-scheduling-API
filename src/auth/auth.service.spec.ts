import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { TokenCryptoService } from '../common/crypto/token-crypto.service';
import { YoutubeOAuthConfig } from './config/youtube-oauth.config';
import { PlatformAccountRepository } from './repositories/platform-account.repository';
import { AuthService } from './auth.service';

const TEST_KEY = 'b'.repeat(64);

describe('AuthService', () => {
  let service: AuthService;

  const platformAccountRepository = {
    upsertOAuthAccount: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [
            () => ({
              GOOGLE_CLIENT_ID: 'client-id',
              GOOGLE_CLIENT_SECRET: 'client-secret',
              OAUTH_CALLBACK_BASE_URL: 'http://localhost:3000',
              TOKEN_ENCRYPTION_KEY: TEST_KEY,
            }),
          ],
        }),
      ],
      providers: [
        AuthService,
        YoutubeOAuthConfig,
        TokenCryptoService,
        {
          provide: PlatformAccountRepository,
          useValue: platformAccountRepository,
        },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('builds a YouTube OAuth connect URL', () => {
    const url = service.buildYoutubeConnectUrl();

    expect(url).toContain('accounts.google.com/o/oauth2/v2/auth');
    expect(url).toContain('client_id=client-id');
    expect(url).toContain('youtube.force-ssl');
    expect(url).toContain('state=');
  });
});
