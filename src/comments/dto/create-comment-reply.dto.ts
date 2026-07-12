import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateCommentReplyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content: string;
}
