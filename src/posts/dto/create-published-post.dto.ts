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

  @IsString()
  @MaxLength(255)
  externalPostId: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  content?: string;

  @IsOptional()
  @IsDateString()
  publishedAt?: string;
}
