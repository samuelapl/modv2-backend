import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Permission } from '../../common/enums/permissions.enum';
import { RequestUserContext } from '../personnel/services/drivers.service';
import { ExamBankService } from './exam-bank.service';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { QueryExamQuestionsDto } from './dto/query-exam-questions.dto';
import { UpdateExamQuestionDto } from './dto/update-exam-question.dto';
import { UpdateExamQuotasDto } from './dto/update-exam-quotas.dto';
import { CreateExamTopicDto } from './dto/create-exam-topic.dto';
import { UpdateExamTopicDto } from './dto/update-exam-topic.dto';

@ApiTags('Examinations - Question Bank')
@ApiBearerAuth('JWT-auth')
@Controller('examinations/bank')
export class ExamBankController {
  constructor(private readonly service: ExamBankService) {}

  // ---------------------------------------------------------------------------
  // Topic Management Routes
  // ---------------------------------------------------------------------------

  @Get('topics')
  @ApiOperation({ summary: 'List all exam question bank topics' })
  @RequireAnyPermission(
    Permission.EXAMS_MANAGE_BANK,
    Permission.EXAMS_GRADE_LOCKED,
    Permission.TRAINING_MANAGE_COURSES,
  )
  async listTopics() {
    return this.service.listTopics();
  }

  @Post('topics')
  @ApiOperation({ summary: 'Create a new exam question bank topic (auto-rebalances quotas to 100%)' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async createTopic(@Body() dto: CreateExamTopicDto) {
    return this.service.createTopic(dto);
  }

  @Patch('topics/:id')
  @ApiOperation({ summary: 'Update an existing exam topic' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async updateTopic(@Param('id') id: string, @Body() dto: UpdateExamTopicDto) {
    return this.service.updateTopic(id, dto);
  }

  @Delete('topics/:id')
  @ApiOperation({ summary: 'Delete an exam topic (auto-rebalances quotas for remaining topics)' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async deleteTopic(@Param('id') id: string) {
    return this.service.deleteTopic(id);
  }

  // ---------------------------------------------------------------------------
  // Questions & Quotas
  // ---------------------------------------------------------------------------

  @Get()
  @ApiOperation({ summary: 'Query exam questions from the Question Bank' })
  @RequireAnyPermission(
    Permission.EXAMS_MANAGE_BANK,
    Permission.EXAMS_GRADE_LOCKED,
    Permission.TRAINING_MANAGE_COURSES,
  )
  async findQuestions(@Query() query: QueryExamQuestionsDto) {
    return this.service.findQuestions(query);
  }

  @Get('quotas')
  @ApiOperation({ summary: 'Get topic quotas for a vehicle category (100% allocation guaranteed)' })
  @RequireAnyPermission(
    Permission.EXAMS_MANAGE_BANK,
    Permission.EXAMS_GRADE_LOCKED,
  )
  async getTopicQuotas(@Query('categoryCode') categoryCode?: string) {
    return this.service.getTopicQuotas(categoryCode);
  }

  @Put('quotas')
  @ApiOperation({ summary: 'Update topic quotas for vehicle categories (Must sum to 100%)' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async updateTopicQuotas(@Body() dto: UpdateExamQuotasDto) {
    return this.service.updateTopicQuotas(dto);
  }

  @Get('next-code')
  @ApiOperation({ summary: 'Get next available question code for a topic category' })
  @RequireAnyPermission(
    Permission.EXAMS_MANAGE_BANK,
    Permission.EXAMS_GRADE_LOCKED,
    Permission.TRAINING_MANAGE_COURSES,
  )
  async getNextCode(@Query('topicCategory') topicCategory: string) {
    return this.service.getNextCode(topicCategory);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get single exam question by ID' })
  @RequireAnyPermission(
    Permission.EXAMS_MANAGE_BANK,
    Permission.EXAMS_GRADE_LOCKED,
  )
  async findQuestionById(@Param('id') id: string) {
    return this.service.findQuestionById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new exam question' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async createQuestion(
    @Body() dto: CreateExamQuestionDto,
    @CurrentUser() user: RequestUserContext,
  ) {
    return this.service.createQuestion(dto, user.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an existing exam question' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async updateQuestion(
    @Param('id') id: string,
    @Body() dto: UpdateExamQuestionDto,
  ) {
    return this.service.updateQuestion(id, dto);
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Toggle active status of an exam question' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async toggleActive(@Param('id') id: string) {
    return this.service.toggleActive(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an exam question' })
  @RequirePermissions(Permission.EXAMS_MANAGE_BANK)
  async deleteQuestion(@Param('id') id: string) {
    return this.service.deleteQuestion(id);
  }
}
