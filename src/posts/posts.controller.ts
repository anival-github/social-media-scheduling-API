import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CreatePublishedPostDto } from './dto/create-published-post.dto';
import { PostsService } from './posts.service';
import { PublishedPostSummary } from './types/published-post-summary.types';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createPublishedPost(
    @Body() dto: CreatePublishedPostDto,
  ): Promise<{ data: PublishedPostSummary }> {
    return this.postsService
      .createPublishedPost(dto)
      .then((data) => ({ data }));
  }
}
