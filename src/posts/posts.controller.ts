import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CreatePublishedPostDto } from './dto/create-published-post.dto';
import { PostsService } from './posts.service';
import { PublishedPostSummary } from './types/published-post-summary.types';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createPublishedPost(
    @Body() dto: CreatePublishedPostDto,
  ): Promise<{ data: PublishedPostSummary }> {
    const data = await this.postsService.createPublishedPost(dto);
    return { data };
  }

  @Get(':postId')
  async getPublishedPost(
    @Param('postId', ParseUUIDPipe) postId: string,
  ): Promise<{ data: PublishedPostSummary }> {
    const data = await this.postsService.getPublishedPost(postId);
    return { data };
  }
}
