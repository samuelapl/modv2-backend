import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Permission } from '../../common/enums/permissions.enum';
import { RequestUserContext } from '../personnel/services/drivers.service';
import { ExamSessionService } from './exam-session.service';
import { StartExamSessionDto } from './dto/start-exam-session.dto';
import { SaveSessionAnswerDto } from './dto/save-session-answer.dto';
import { RecordViolationDto } from './dto/record-violation.dto';
import { QueryExamSessionsDto } from './dto/query-exam-sessions.dto';

@ApiTags('Examinations - Digital Kiosk Sessions')
@ApiBearerAuth('JWT-auth')
@Controller('examinations/session')
export class ExamSessionController {
  constructor(private readonly service: ExamSessionService) {}

  @Post('start')
  @ApiOperation({ summary: 'Launch or resume an exam session for a candidate (Examiner check-in)' })
  @RequirePermissions(Permission.EXAMS_GRADE_LOCKED)
  async startSession(
    @Body() dto: StartExamSessionDto,
    @CurrentUser() examiner: RequestUserContext,
  ) {
    return this.service.startSession(dto, examiner);
  }

  @Get('check/:serviceNumber')
  @ApiOperation({ summary: 'Check candidate active session by service number' })
  @RequireAnyPermission(
    Permission.EXAMS_GRADE_LOCKED,
    Permission.EXAMS_MANAGE_SCHEDULES,
    Permission.EXAMS_MANAGE_BANK,
  )
  async checkCandidateActiveSession(@Param('serviceNumber') serviceNumber: string) {
    return this.service.checkCandidateActiveSession(serviceNumber);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get session state, questions and remaining timer' })
  async getActiveSession(@Param('id') sessionId: string) {
    return this.service.getActiveSession(sessionId);
  }

  @Post(':id/answer')
  @ApiOperation({ summary: 'Save answer in real-time during examination' })
  async saveAnswer(
    @Param('id') sessionId: string,
    @Body() dto: SaveSessionAnswerDto,
  ) {
    return this.service.saveAnswer(sessionId, dto);
  }

  @Post(':id/violation')
  @ApiOperation({ summary: 'Log anti-cheat / proctoring violation event' })
  async recordViolation(
    @Param('id') sessionId: string,
    @Body() dto: RecordViolationDto,
  ) {
    return this.service.recordViolation(sessionId, dto);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit and grade examination session' })
  async submitAndGrade(
    @Param('id') sessionId: string,
    @CurrentUser() user: RequestUserContext,
  ) {
    return this.service.submitAndGrade(sessionId, undefined, user?.id);
  }

  @Get()
  @ApiOperation({ summary: 'Query digital exam sessions (monitoring / audits)' })
  @RequireAnyPermission(
    Permission.EXAMS_GRADE_LOCKED,
    Permission.EXAMS_MANAGE_SCHEDULES,
    Permission.EXAMS_MANAGE_BANK,
  )
  async querySessions(@Query() query: QueryExamSessionsDto) {
    return this.service.querySessions(query);
  }

  @Post('sweep')
  @ApiOperation({ summary: 'Sweeper for expired active sessions' })
  @RequirePermissions(Permission.EXAMS_GRADE_LOCKED)
  async sweepExpiredSessions() {
    return this.service.sweepExpiredSessions();
  }
}
