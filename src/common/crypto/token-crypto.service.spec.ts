import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { TokenCryptoService } from './token-crypto.service';

const TEST_KEY = 'a'.repeat(64);

describe('TokenCryptoService', () => {
  let service: TokenCryptoService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => ({ TOKEN_ENCRYPTION_KEY: TEST_KEY })],
        }),
      ],
      providers: [TokenCryptoService],
    }).compile();

    service = module.get(TokenCryptoService);
  });

  it('encrypts and decrypts tokens', () => {
    const encrypted = service.encrypt('secret-token');
    expect(encrypted.startsWith('enc:v1:')).toBe(true);
    expect(service.decryptIfNeeded(encrypted)).toBe('secret-token');
  });

  it('returns plain values unchanged', () => {
    expect(service.decryptIfNeeded('stub-access-token')).toBe(
      'stub-access-token',
    );
  });

  it('signs and verifies OAuth state', () => {
    const state = service.signState('nonce-123');
    expect(service.verifyState(state)).toBe(true);
    expect(service.verifyState('tampered.state')).toBe(false);
  });
});
