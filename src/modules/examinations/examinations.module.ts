import { Module } from '@nestjs/common';
import { ExaminationsController } from './examinations.controller';
import { ExaminationsService } from './examinations.service';
import { ExamBankController } from './exam-bank.controller';
import { ExamBankService } from './exam-bank.service';
import { ExamSessionController } from './exam-session.controller';
import { ExamSessionService } from './exam-session.service';

@Module({
  controllers: [
    ExaminationsController,
    ExamBankController,
    ExamSessionController,
  ],
  providers: [
    ExaminationsService,
    ExamBankService,
    ExamSessionService,
  ],
  exports: [
    ExaminationsService,
    ExamBankService,
    ExamSessionService,
  ],
})
export class ExaminationsModule {}
