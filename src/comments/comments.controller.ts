import {
  HttpCode,
  HttpStatus,
  Controller,
  Get,
  Param,
  Post,
  Body,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CreateCommentReplyDto } from './dto/create-comment-reply.dto';
import {
  CommentResponseDto,
  CommentsListResponseDto,
} from './dto/comment-response.dto';
import { ListCommentsQueryDto } from './dto/list-comments-query.dto';

@Controller('posts/:postId/comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get()
  listComments(
    @Param('postId', ParseUUIDPipe) postId: string,
    @Query() query: ListCommentsQueryDto,
  ): Promise<CommentsListResponseDto> {
    return this.commentsService.getComments(postId, query);
  }

  @Post(':commentId/replies')
  @HttpCode(HttpStatus.CREATED)
  createReply(
    @Param('postId', ParseUUIDPipe) postId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: CreateCommentReplyDto,
  ): Promise<CommentResponseDto> {
    return this.commentsService.replyToComment(postId, commentId, dto);
  }
}
