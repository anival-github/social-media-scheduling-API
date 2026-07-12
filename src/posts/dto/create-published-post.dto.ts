import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreatePublishedPostDto {
  @IsUUID()
  platformAccountId: string;

  /**
   * Platform-native content identifier (e.g. YouTube videoId).
   * Resolved to the correct platform by the account it belongs to.
   */
  @IsString()
  @MaxLength(255)
  externalPostId: string;

  @IsOptional()
  @IsDateString()
  publishedAt?: string;
}
