import { Injectable } from '@nestjs/common';
import {
  ApplicationStatus,
  ExamOutcome,
  ExamSessionStatus,
  ExamTopicCategory,
  ExamType,
  PersonnelStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestUserContext } from '../personnel/services/drivers.service';
import { StartExamSessionDto } from './dto/start-exam-session.dto';
import { SaveSessionAnswerDto } from './dto/save-session-answer.dto';
import { RecordViolationDto } from './dto/record-violation.dto';
import { QueryExamSessionsDto } from './dto/query-exam-sessions.dto';
import { PaginatedResult } from '../../common/dto/paginated-result.dto';
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
} from '../../common/errors';

const INELIGIBLE_PERSONNEL: PersonnelStatus[] = [
  PersonnelStatus.SUSPENDED,
  PersonnelStatus.SEPARATED,
  PersonnelStatus.RETIRED,
];

const ALL_TOPIC_CATEGORIES: ExamTopicCategory[] = [
  ExamTopicCategory.ROAD_SIGNS,
  ExamTopicCategory.TRAFFIC_RULES,
  ExamTopicCategory.SAFETY_MECHANICS,
  ExamTopicCategory.MILITARY_REGULATIONS,
];

@Injectable()
export class ExamSessionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to sanitize a question for the kiosk runner.
   * NEVER exposes correctOptionId or explanation to the client.
   */
  private sanitizeQuestion(q: any) {
    const rawOptions = Array.isArray(q.options) ? q.options : [];
    const options = rawOptions.map((opt: any) => ({
      id: opt.id,
      text: opt.text,
      imageUrl: opt.imageUrl || null,
    }));

    return {
      id: q.id,
      code: q.code,
      categoryCode: q.categoryCode,
      topicCategory: q.topicCategory,
      questionText: q.questionText,
      questionImageUrl: q.questionImageUrl || null,
      options,
      points: 20,
    };
  }

  /**
   * Helper to shuffle an array (Fisher-Yates).
   */
  private shuffle<T>(array: T[]): T[] {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /**
   * Start a new theoretical exam session or resume an existing in-progress one.
   */
  async startSession(dto: StartExamSessionDto, examiner: RequestUserContext) {
    const categoryCode = dto.categoryCode.trim().toUpperCase();

    // 1. Resolve Driver Profile
    let driver;
    if (dto.driverProfileId) {
      driver = await this.prisma.driverProfile.findUnique({
        where: { id: dto.driverProfileId },
        include: { unit: { select: { id: true, code: true, name: true } } },
      });
    } else if (dto.serviceNumber) {
      driver = await this.prisma.driverProfile.findUnique({
        where: { serviceNumber: dto.serviceNumber.trim().toUpperCase() },
        include: { unit: { select: { id: true, code: true, name: true } } },
      });
    }

    if (!driver) {
      throw new AppNotFoundException(
        'EXAM_DRIVER_NOT_FOUND',
        {},
        'Candidate driver profile not found.',
      );
    }

    // 2. Separation of duties & personnel status
    if (driver.userId === examiner.id) {
      throw new AppForbiddenException(
        'EXAM_SEPARATION_OF_DUTIES',
        {},
        'Separation of Duties: An examiner cannot launch an exam for themselves.',
      );
    }

    if (INELIGIBLE_PERSONNEL.includes(driver.personnelStatus)) {
      throw new AppBadRequestException(
        'EXAM_DRIVER_INELIGIBLE_STATUS',
        { status: driver.personnelStatus },
        `Driver with status ${driver.personnelStatus} cannot take examinations.`,
      );
    }

    // 3. Resolve Vehicle Category
    const category = await this.prisma.vehicleCategory.findUnique({
      where: { code: categoryCode },
    });
    if (!category) {
      throw new AppNotFoundException(
        'EXAM_CATEGORY_NOT_FOUND',
        { categoryCode },
        `Vehicle category ${categoryCode} not found.`,
      );
    }

    // 4. Resolve Candidate Application
    const appWhere: any = {
      driverProfileId: driver.id,
      status: ApplicationStatus.EXAM_PENDING,
      requestedCategories: {
        some: { category: { code: categoryCode } },
      },
    };
    if (dto.applicationId) {
      appWhere.id = dto.applicationId;
    }

    const application = await this.prisma.application.findFirst({
      where: appWhere,
      include: {
        requestedCategories: { include: { category: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!application) {
      throw new AppBadRequestException(
        'EXAM_APPLICATION_NOT_EXAM_PENDING',
        {},
        `No application in EXAM_PENDING status found for driver ${driver.serviceNumber} and category ${categoryCode}.`,
      );
    }

    // 5. Prevent retaking if already passed
    const existingPass = await this.prisma.examinationRecord.findFirst({
      where: {
        driverProfileId: driver.id,
        applicationId: application.id,
        categoryCode,
        examType: ExamType.THEORETICAL,
        outcome: ExamOutcome.PASS,
      },
    });
    if (existingPass) {
      throw new AppConflictException(
        'EXAM_PASS_ALREADY_LOCKED',
        { categoryCode, examType: ExamType.THEORETICAL },
        `Candidate already holds a locked PASS record for ${categoryCode} theory.`,
      );
    }

    // 6. Check for Existing Active Session (State Recovery / Disconnect Handling)
    const existingSession = await this.prisma.examSession.findFirst({
      where: {
        driverProfileId: driver.id,
        applicationId: application.id,
        categoryCode,
        status: ExamSessionStatus.IN_PROGRESS,
      },
      include: {
        answers: {
          include: {
            question: true,
          },
          orderBy: { answeredAt: 'asc' },
        },
      },
    });

    if (existingSession) {
      const now = Date.now();
      const remainingSeconds = Math.max(
        0,
        Math.floor((existingSession.expiresAt.getTime() - now) / 1000),
      );

      // If already expired, auto-grade and proceed to start new or reject
      if (remainingSeconds <= 0) {
        await this.submitAndGrade(existingSession.id, ExamSessionStatus.TIMED_OUT);
      } else {
        // Return existing in-progress session with state intact!
        return {
          session: {
            id: existingSession.id,
            categoryCode: existingSession.categoryCode,
            status: existingSession.status,
            startedAt: existingSession.startedAt,
            expiresAt: existingSession.expiresAt,
            remainingSeconds,
            durationMinutes: existingSession.durationMinutes,
            totalQuestions: existingSession.totalQuestions,
            passingScorePercent: existingSession.passingScorePercent,
            violationCount: existingSession.violationCount,
          },
          candidate: {
            id: driver.id,
            serviceNumber: driver.serviceNumber,
            fullName: driver.fullName,
            fullNameAm: driver.fullNameAm,
            photoUrl: driver.photoUrl,
            unit: driver.unit?.name || driver.unit?.code,
          },
          questions: existingSession.answers.map((a) => this.sanitizeQuestion(a.question)),
          answers: existingSession.answers.map((a) => ({
            questionId: a.questionId,
            selectedOptionId: a.selectedOptionId,
            isFlagged: a.isFlagged,
          })),
        };
      }
    }

    // 7. Question Bank Drawing: Select 5 questions (each worth 20 points) across topics
    const activeQuestions = await this.prisma.examQuestion.findMany({
      where: {
        isActive: true,
      },
    });

    if (activeQuestions.length === 0) {
      throw new AppBadRequestException(
        'EXAM_NO_QUESTIONS_AVAILABLE',
        {},
        'No active questions available in the question bank.',
      );
    }

    const selectedQuestions: typeof activeQuestions = [];

    // Ensure proportional representation across topics where available
    for (const topic of ALL_TOPIC_CATEGORIES) {
      const topicQuestions = activeQuestions.filter(
        (q) => q.topicCategory === topic && !selectedQuestions.some((sq) => sq.id === q.id),
      );
      if (topicQuestions.length > 0) {
        selectedQuestions.push(this.shuffle(topicQuestions)[0]);
      }
    }

    // Fill remaining up to 5 questions from the remaining pool
    const remainingPool = this.shuffle(
      activeQuestions.filter((q) => !selectedQuestions.some((sq) => sq.id === q.id)),
    );
    while (selectedQuestions.length < 5 && remainingPool.length > 0) {
      selectedQuestions.push(remainingPool.pop()!);
    }

    // Final shuffle so questions appear in random order
    const finalQuestions = this.shuffle(selectedQuestions);

    const durationMinutes = dto.durationMinutes || 45;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000);

    // 8. Create Session and initial Answer records in transaction
    const newSession = await this.prisma.$transaction(async (tx) => {
      const session = await tx.examSession.create({
        data: {
          applicationId: application.id,
          driverProfileId: driver.id,
          categoryCode,
          examinerUserId: examiner.id,
          startedAt: now,
          expiresAt,
          durationMinutes,
          totalQuestions: finalQuestions.length,
          passingScorePercent: 75,
          status: ExamSessionStatus.IN_PROGRESS,
          answers: {
            createMany: {
              data: finalQuestions.map((q) => ({
                questionId: q.id,
                selectedOptionId: null,
                isFlagged: false,
              })),
            },
          },
        },
      });

      return session;
    });

    return {
      session: {
        id: newSession.id,
        categoryCode: newSession.categoryCode,
        status: newSession.status,
        startedAt: newSession.startedAt,
        expiresAt: newSession.expiresAt,
        remainingSeconds: durationMinutes * 60,
        durationMinutes: newSession.durationMinutes,
        totalQuestions: newSession.totalQuestions,
        passingScorePercent: newSession.passingScorePercent,
        violationCount: 0,
      },
      candidate: {
        id: driver.id,
        serviceNumber: driver.serviceNumber,
        fullName: driver.fullName,
        fullNameAm: driver.fullNameAm,
        photoUrl: driver.photoUrl,
        unit: driver.unit?.name || driver.unit?.code,
      },
      questions: finalQuestions.map((q) => this.sanitizeQuestion(q)),
      answers: finalQuestions.map((q) => ({
        questionId: q.id,
        selectedOptionId: null,
        isFlagged: false,
      })),
    };
  }

  /**
   * Retrieve active session state and questions for the kiosk runner.
   */
  async getActiveSession(sessionId: string) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        driverProfile: {
          include: { unit: { select: { id: true, code: true, name: true } } },
        },
        answers: {
          include: { question: true },
          orderBy: { answeredAt: 'asc' },
        },
      },
    });

    if (!session) {
      throw new AppNotFoundException('EXAM_SESSION_NOT_FOUND', { sessionId }, 'Exam session not found.');
    }

    const remainingSeconds = Math.max(
      0,
      Math.floor((session.expiresAt.getTime() - Date.now()) / 1000),
    );

    // If active but time has run out, auto-submit and return graded result
    if (session.status === ExamSessionStatus.IN_PROGRESS && remainingSeconds <= 0) {
      return this.submitAndGrade(sessionId, ExamSessionStatus.TIMED_OUT);
    }

    return {
      session: {
        id: session.id,
        categoryCode: session.categoryCode,
        status: session.status,
        startedAt: session.startedAt,
        expiresAt: session.expiresAt,
        remainingSeconds,
        durationMinutes: session.durationMinutes,
        totalQuestions: session.totalQuestions,
        passingScorePercent: session.passingScorePercent,
        violationCount: session.violationCount,
        scorePercent: session.scorePercent,
        outcome: session.outcome,
      },
      candidate: {
        id: session.driverProfile.id,
        serviceNumber: session.driverProfile.serviceNumber,
        fullName: session.driverProfile.fullName,
        fullNameAm: session.driverProfile.fullNameAm,
        photoUrl: session.driverProfile.photoUrl,
        unit: session.driverProfile.unit?.name || session.driverProfile.unit?.code,
      },
      questions: session.answers.map((a) => this.sanitizeQuestion(a.question)),
      answers: session.answers.map((a) => ({
        questionId: a.questionId,
        selectedOptionId: a.selectedOptionId,
        isFlagged: a.isFlagged,
      })),
    };
  }

  /**
   * Check active session by driver service number.
   */
  async checkCandidateActiveSession(serviceNumber: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { serviceNumber: serviceNumber.trim().toUpperCase() },
      include: { unit: { select: { id: true, code: true, name: true } } },
    });

    if (!driver) {
      throw new AppNotFoundException('EXAM_DRIVER_NOT_FOUND', {}, 'Candidate not found.');
    }

    const session = await this.prisma.examSession.findFirst({
      where: {
        driverProfileId: driver.id,
        status: ExamSessionStatus.IN_PROGRESS,
      },
      orderBy: { startedAt: 'desc' },
    });

    if (!session) {
      const lastCompletedSession = await this.prisma.examSession.findFirst({
        where: {
          driverProfileId: driver.id,
          status: { in: [ExamSessionStatus.SUBMITTED, ExamSessionStatus.TIMED_OUT] },
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          answers: { include: { question: true } },
          driverProfile: { include: { unit: true } },
        },
      });

      return {
        hasActiveSession: false,
        candidate: driver,
        latestScorecard: lastCompletedSession ? this.buildResultSummary(lastCompletedSession) : null,
      };
    }

    const remainingSeconds = Math.max(
      0,
      Math.floor((session.expiresAt.getTime() - Date.now()) / 1000),
    );

    if (remainingSeconds <= 0) {
      const scorecard = await this.submitAndGrade(session.id, ExamSessionStatus.TIMED_OUT);
      return { hasActiveSession: false, candidate: driver, latestScorecard: scorecard };
    }

    return {
      hasActiveSession: true,
      sessionId: session.id,
      categoryCode: session.categoryCode,
      remainingSeconds,
      candidate: driver,
    };
  }

  /**
   * Save a single answer in real-time.
   */
  async saveAnswer(sessionId: string, dto: SaveSessionAnswerDto) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new AppNotFoundException('EXAM_SESSION_NOT_FOUND', { sessionId }, 'Session not found.');
    }

    if (session.status !== ExamSessionStatus.IN_PROGRESS) {
      throw new AppBadRequestException(
        'EXAM_SESSION_NOT_ACTIVE',
        { status: session.status },
        `Cannot save answer. Session status is ${session.status}.`,
      );
    }

    if (Date.now() >= session.expiresAt.getTime()) {
      await this.submitAndGrade(sessionId, ExamSessionStatus.TIMED_OUT);
      throw new AppBadRequestException(
        'EXAM_SESSION_EXPIRED',
        {},
        'Exam session time has expired. Exam auto-submitted.',
      );
    }

    await this.prisma.examSessionAnswer.upsert({
      where: {
        sessionId_questionId: {
          sessionId,
          questionId: dto.questionId,
        },
      },
      update: {
        selectedOptionId: dto.selectedOptionId ?? null,
        isFlagged: dto.isFlagged ?? false,
        answeredAt: new Date(),
      },
      create: {
        sessionId,
        questionId: dto.questionId,
        selectedOptionId: dto.selectedOptionId ?? null,
        isFlagged: dto.isFlagged ?? false,
        answeredAt: new Date(),
      },
    });

    return { success: true, savedAt: new Date() };
  }

  /**
   * Record a proctoring violation (e.g. tab blur, fullscreen exit).
   */
  async recordViolation(sessionId: string, dto: RecordViolationDto) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.status !== ExamSessionStatus.IN_PROGRESS) {
      return { success: false };
    }

    const updated = await this.prisma.examSession.update({
      where: { id: sessionId },
      data: {
        violationCount: { increment: 1 },
      },
    });

    return { success: true, violationCount: updated.violationCount };
  }

  /**
   * Submit and auto-grade the session into a locked ExaminationRecord.
   */
  async submitAndGrade(
    sessionId: string,
    forcedStatus?: ExamSessionStatus,
    examinerUserId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.examSession.findUnique({
        where: { id: sessionId },
        include: {
          answers: {
            include: { question: true },
          },
          driverProfile: {
            include: { unit: { select: { id: true, code: true, name: true } } },
          },
          application: {
            include: {
              requestedCategories: { include: { category: true } },
            },
          },
        },
      });

      if (!session) {
        throw new AppNotFoundException('EXAM_SESSION_NOT_FOUND', { sessionId }, 'Session not found.');
      }

      // If already submitted/timed out, return existing results
      if (session.status === ExamSessionStatus.SUBMITTED || session.status === ExamSessionStatus.TIMED_OUT) {
        return this.buildResultSummary(session);
      }

      const totalQuestions = session.totalQuestions || session.answers.length;
      let totalCorrect = 0;
      const topicStats: Record<
        ExamTopicCategory,
        { total: number; correct: number }
      > = {
        ROAD_SIGNS: { total: 0, correct: 0 },
        TRAFFIC_RULES: { total: 0, correct: 0 },
        SAFETY_MECHANICS: { total: 0, correct: 0 },
        MILITARY_REGULATIONS: { total: 0, correct: 0 },
      };

      for (const answer of session.answers) {
        const topic = answer.question.topicCategory;
        if (topicStats[topic]) {
          topicStats[topic].total++;
        }

        const isCorrect =
          Boolean(answer.selectedOptionId) &&
          answer.selectedOptionId === answer.question.correctOptionId;

        if (isCorrect) {
          totalCorrect++;
          if (topicStats[topic]) {
            topicStats[topic].correct++;
          }
        }
      }

      const scorePercent =
        totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
      const outcome =
        scorePercent >= session.passingScorePercent ? ExamOutcome.PASS : ExamOutcome.FAIL;

      const finalStatus = forcedStatus || ExamSessionStatus.SUBMITTED;

      // Create official locked ExaminationRecord
      const examRecord = await tx.examinationRecord.create({
        data: {
          driverProfileId: session.driverProfileId,
          applicationId: session.applicationId,
          examType: ExamType.THEORETICAL,
          categoryCode: session.categoryCode,
          scorePercent,
          outcome,
          examinerUserId: examinerUserId || session.examinerUserId,
          isLocked: true,
          examDate: new Date(),
          notes:
            finalStatus === ExamSessionStatus.TIMED_OUT
              ? `Theoretical exam auto-graded on timeout. Score: ${scorePercent}% (${totalCorrect}/${totalQuestions}). Violations logged: ${session.violationCount}.`
              : `Digital kiosk theoretical exam. Score: ${scorePercent}% (${totalCorrect}/${totalQuestions}). Violations logged: ${session.violationCount}.`,
        },
      });

      // Update session with outcome and lock record link
      const updatedSession = await tx.examSession.update({
        where: { id: sessionId },
        data: {
          status: finalStatus,
          scorePercent,
          outcome,
          examinationRecordId: examRecord.id,
        },
        include: {
          answers: { include: { question: true } },
          driverProfile: { include: { unit: { select: { id: true, code: true, name: true } } } },
          application: { include: { requestedCategories: { include: { category: true } } } },
        },
      });

      // Check if application workflow can advance to READY_FOR_APPROVAL
      if (outcome === ExamOutcome.PASS && session.applicationId) {
        const passedRecords = await tx.examinationRecord.findMany({
          where: {
            applicationId: session.applicationId,
            outcome: ExamOutcome.PASS,
          },
          select: { categoryCode: true, examType: true },
        });

        const passedTheory = new Set(
          passedRecords
            .filter((r) => r.examType === ExamType.THEORETICAL)
            .map((r) => r.categoryCode),
        );
        const passedPractical = new Set(
          passedRecords
            .filter((r) => r.examType === ExamType.PRACTICAL)
            .map((r) => r.categoryCode),
        );

        const requiredCats = session.application.requestedCategories.map((rc) => rc.category);
        const allPassed =
          requiredCats.length > 0 &&
          requiredCats.every(
            (c) => passedTheory.has(c.code) && passedPractical.has(c.code),
          );

        if (allPassed) {
          await tx.application.update({
            where: { id: session.applicationId },
            data: {
              status: ApplicationStatus.READY_FOR_APPROVAL,
              currentStage: 'Ready for Command Approval',
            },
          });
        }
      }

      return this.buildResultSummary(updatedSession, topicStats);
    });
  }

  /**
   * Helper to format the final scorecard result.
   */
  private buildResultSummary(session: any, topicStats?: any) {
    if (!topicStats) {
      topicStats = {
        ROAD_SIGNS: { total: 0, correct: 0 },
        TRAFFIC_RULES: { total: 0, correct: 0 },
        SAFETY_MECHANICS: { total: 0, correct: 0 },
        MILITARY_REGULATIONS: { total: 0, correct: 0 },
      };

      for (const a of session.answers || []) {
        const t = a.question.topicCategory;
        if (topicStats[t]) {
          topicStats[t].total++;
          if (a.selectedOptionId === a.question.correctOptionId) {
            topicStats[t].correct++;
          }
        }
      }
    }

    const totalQuestions = session.totalQuestions || session.answers?.length || 0;
    const totalCorrect = Object.values(topicStats).reduce(
      (sum: number, t: any) => sum + (t.correct || 0),
      0,
    );

    return {
      sessionId: session.id,
      status: session.status,
      categoryCode: session.categoryCode,
      scorePercent: session.scorePercent,
      outcome: session.outcome,
      passingScorePercent: session.passingScorePercent,
      totalQuestions,
      totalCorrect,
      violationCount: session.violationCount,
      examinationRecordId: session.examinationRecordId,
      topicBreakdown: topicStats,
      candidate: {
        id: session.driverProfile?.id,
        serviceNumber: session.driverProfile?.serviceNumber,
        fullName: session.driverProfile?.fullName,
        fullNameAm: session.driverProfile?.fullNameAm,
        photoUrl: session.driverProfile?.photoUrl,
        unit: session.driverProfile?.unit?.name || session.driverProfile?.unit?.code,
      },
    };
  }

  /**
   * Query examination sessions list for examiner monitoring.
   */
  async querySessions(query: QueryExamSessionsDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.status) {
      where.status = query.status;
    }
    if (query.categoryCode) {
      where.categoryCode = query.categoryCode.trim().toUpperCase();
    }
    if (query.search) {
      where.OR = [
        { driverProfile: { serviceNumber: { contains: query.search, mode: 'insensitive' } } },
        { driverProfile: { fullName: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.examSession.findMany({
        where,
        include: {
          driverProfile: {
            select: {
              id: true,
              serviceNumber: true,
              fullName: true,
              fullNameAm: true,
              photoUrl: true,
              unit: { select: { id: true, code: true, name: true } },
            },
          },
          examiner: {
            select: { id: true, serviceNumber: true, fullName: true },
          },
        },
        orderBy: { startedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.examSession.count({ where }),
    ]);

    return new PaginatedResult(items, total, page, limit);
  }

  /**
   * Auto-grade any orphaned sessions where timer has expired.
   */
  async sweepExpiredSessions() {
    const expiredSessions = await this.prisma.examSession.findMany({
      where: {
        status: ExamSessionStatus.IN_PROGRESS,
        expiresAt: { lt: new Date() },
      },
      select: { id: true },
    });

    const results = [];
    for (const session of expiredSessions) {
      try {
        const res = await this.submitAndGrade(session.id, ExamSessionStatus.TIMED_OUT);
        results.push(res);
      } catch (e) {
        // Continue sweeping other sessions
      }
    }

    return { sweptCount: results.length };
  }
}
