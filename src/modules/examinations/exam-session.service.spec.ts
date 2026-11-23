import { Test, TestingModule } from '@nestjs/testing';
import {
  ApplicationStatus,
  ExamOutcome,
  ExamSessionStatus,
  ExamType,
  PersonnelStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ExamSessionService } from './exam-session.service';
import { RequestUserContext } from '../personnel/services/drivers.service';

const mockExaminer: RequestUserContext = {
  id: 'examiner-user-id',
  serviceNumber: 'MOD-EXAM-001',
  unitId: 'unit-1',
  resolvedPermissions: ['exams:grade_locked'],
};

const mockDriver = {
  id: 'driver-id-1',
  userId: 'driver-user-id',
  serviceNumber: 'MOD-100200',
  fullName: 'Cpl. Abebe Tadesse',
  fullNameAm: 'ኮርፖራል አበበ ታደሰ',
  personnelStatus: PersonnelStatus.ACTIVE,
  photoUrl: null,
  unit: { id: 'unit-1', code: 'LOG-CORPS', name: 'Logistics' },
};

const mockApplication = {
  id: 'app-id-1',
  applicationNumber: 'APP-2026-00050',
  driverProfileId: 'driver-id-1',
  status: ApplicationStatus.EXAM_PENDING,
  requestedCategories: [
    {
      categoryId: 'cat-lv-id',
      category: { id: 'cat-lv-id', code: 'CAT-LV', name: 'Light Vehicle' },
    },
  ],
};

const mockQuestions = [
  {
    id: 'q-sign-1',
    code: 'Q-SIGNS-001',
    categoryCode: 'COMMON',
    topicCategory: 'ROAD_SIGNS',
    questionText: { en: 'What does a STOP sign mean?', am: 'የቁም ምልክት' },
    questionImageUrl: null,
    options: [
      { id: 'A', text: { en: 'Stop completely' } },
      { id: 'B', text: { en: 'Slow down' } },
    ],
    correctOptionId: 'A',
    points: 1,
    isActive: true,
  },
  {
    id: 'q-rule-1',
    code: 'Q-RULES-001',
    categoryCode: 'COMMON',
    topicCategory: 'TRAFFIC_RULES',
    questionText: { en: 'Right of way at roundabouts?', am: 'አደባባይ' },
    questionImageUrl: null,
    options: [
      { id: 'A', text: { en: 'Yield to circulating traffic' } },
      { id: 'B', text: { en: 'Always speed up' } },
    ],
    correctOptionId: 'A',
    points: 1,
    isActive: true,
  },
  {
    id: 'q-safe-1',
    code: 'Q-SAFE-001',
    categoryCode: 'CAT-LV',
    topicCategory: 'SAFETY_MECHANICS',
    questionText: { en: 'Check tyre pressure when?', am: 'ጎማ' },
    questionImageUrl: null,
    options: [
      { id: 'A', text: { en: 'When tyres are cold' } },
      { id: 'B', text: { en: 'After driving 200km' } },
    ],
    correctOptionId: 'A',
    points: 1,
    isActive: true,
  },
  {
    id: 'q-mil-1',
    code: 'Q-MIL-001',
    categoryCode: 'COMMON',
    topicCategory: 'MILITARY_REGULATIONS',
    questionText: { en: 'Convoy blackout lights?', am: 'ኮንቮይ' },
    questionImageUrl: null,
    options: [
      { id: 'A', text: { en: 'During night tactical movement' } },
      { id: 'B', text: { en: 'In heavy rain' } },
    ],
    correctOptionId: 'A',
    points: 1,
    isActive: true,
  },
];

describe('ExamSessionService', () => {
  let service: ExamSessionService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      driverProfile: {
        findUnique: jest.fn(),
      },
      vehicleCategory: {
        findUnique: jest.fn(),
      },
      application: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      examinationRecord: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      examTopicQuota: {
        findMany: jest.fn(),
      },
      examQuestion: {
        findMany: jest.fn(),
      },
      examSession: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      examSessionAnswer: {
        upsert: jest.fn(),
      },
      $transaction: jest.fn(async (callback) => callback(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExamSessionService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ExamSessionService>(ExamSessionService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('startSession', () => {
    it('throws when candidate driver profile is not found', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.startSession(
          { serviceNumber: 'NON-EXISTENT', categoryCode: 'CAT-LV' },
          mockExaminer,
        ),
      ).rejects.toThrow('Candidate driver profile not found.');
    });

    it('enforces separation of duties (examiner cannot examine self)', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue({
        ...mockDriver,
        userId: mockExaminer.id,
      });

      await expect(
        service.startSession(
          { serviceNumber: mockDriver.serviceNumber, categoryCode: 'CAT-LV' },
          mockExaminer,
        ),
      ).rejects.toThrow('Separation of Duties');
    });

    it('throws when candidate already passed theoretical exam for this category', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.vehicleCategory.findUnique.mockResolvedValue({ code: 'CAT-LV' });
      prisma.application.findFirst.mockResolvedValue(mockApplication);
      prisma.examinationRecord.findFirst.mockResolvedValue({
        id: 'rec-1',
        outcome: ExamOutcome.PASS,
      });

      await expect(
        service.startSession(
          { serviceNumber: mockDriver.serviceNumber, categoryCode: 'CAT-LV' },
          mockExaminer,
        ),
      ).rejects.toThrow('Candidate already holds a locked PASS record');
    });

    it('creates a new session and returns sanitized questions without answer keys', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.vehicleCategory.findUnique.mockResolvedValue({ code: 'CAT-LV' });
      prisma.application.findFirst.mockResolvedValue(mockApplication);
      prisma.examinationRecord.findFirst.mockResolvedValue(null); // No previous pass
      prisma.examSession.findFirst.mockResolvedValue(null); // No active session
      prisma.examTopicQuota.findMany.mockResolvedValue([
        { categoryCode: 'COMMON', topicCategory: 'ROAD_SIGNS', questionCount: 1 },
        { categoryCode: 'COMMON', topicCategory: 'TRAFFIC_RULES', questionCount: 1 },
        { categoryCode: 'CAT-LV', topicCategory: 'SAFETY_MECHANICS', questionCount: 1 },
        { categoryCode: 'COMMON', topicCategory: 'MILITARY_REGULATIONS', questionCount: 1 },
      ]);
      prisma.examQuestion.findMany.mockResolvedValue(mockQuestions);

      const createdSession = {
        id: 'session-new-1',
        categoryCode: 'CAT-LV',
        status: ExamSessionStatus.IN_PROGRESS,
        startedAt: new Date(),
        expiresAt: new Date(Date.now() + 45 * 60 * 1000),
        durationMinutes: 45,
        totalQuestions: 4,
        passingScorePercent: 75,
      };
      prisma.examSession.create.mockResolvedValue(createdSession);

      const result = await service.startSession(
        { serviceNumber: mockDriver.serviceNumber, categoryCode: 'CAT-LV', durationMinutes: 45 },
        mockExaminer,
      );

      expect(result.session.id).toBe('session-new-1');
      expect(result.candidate.serviceNumber).toBe(mockDriver.serviceNumber);
      expect(result.questions.length).toBe(4);

      // Verify answer keys are NEVER leaked!
      for (const q of result.questions) {
        expect((q as any).correctOptionId).toBeUndefined();
        expect((q as any).explanation).toBeUndefined();
      }
    });

    it('recovers state and resumes existing session when rebooted or refreshed', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.vehicleCategory.findUnique.mockResolvedValue({ code: 'CAT-LV' });
      prisma.application.findFirst.mockResolvedValue(mockApplication);
      prisma.examinationRecord.findFirst.mockResolvedValue(null);

      // Active session with 20 minutes remaining
      const existingSession = {
        id: 'session-existing-1',
        categoryCode: 'CAT-LV',
        status: ExamSessionStatus.IN_PROGRESS,
        startedAt: new Date(Date.now() - 25 * 60 * 1000),
        expiresAt: new Date(Date.now() + 20 * 60 * 1000),
        durationMinutes: 45,
        totalQuestions: 4,
        passingScorePercent: 75,
        violationCount: 1,
        answers: [
          {
            questionId: mockQuestions[0].id,
            selectedOptionId: 'A',
            isFlagged: false,
            question: mockQuestions[0],
          },
          {
            questionId: mockQuestions[1].id,
            selectedOptionId: null,
            isFlagged: true,
            question: mockQuestions[1],
          },
        ],
      };
      prisma.examSession.findFirst.mockResolvedValue(existingSession);

      const result = await service.startSession(
        { serviceNumber: mockDriver.serviceNumber, categoryCode: 'CAT-LV' },
        mockExaminer,
      );

      expect(result.session.id).toBe('session-existing-1');
      expect(result.session.remainingSeconds).toBeGreaterThan(1000);
      expect(result.answers[0].selectedOptionId).toBe('A');
      expect(result.answers[1].isFlagged).toBe(true);
      expect(prisma.examSession.create).not.toHaveBeenCalled();
    });
  });

  describe('saveAnswer', () => {
    it('saves candidate answer during active session', async () => {
      prisma.examSession.findUnique.mockResolvedValue({
        id: 'session-1',
        status: ExamSessionStatus.IN_PROGRESS,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });

      const res = await service.saveAnswer('session-1', {
        questionId: 'q-sign-1',
        selectedOptionId: 'A',
        isFlagged: true,
      });

      expect(res.success).toBe(true);
      expect(prisma.examSessionAnswer.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { sessionId_questionId: { sessionId: 'session-1', questionId: 'q-sign-1' } },
          update: expect.objectContaining({ selectedOptionId: 'A', isFlagged: true }),
        }),
      );
    });

    it('rejects saving and auto-submits when session time has expired', async () => {
      prisma.examSession.findUnique.mockResolvedValue({
        id: 'session-1',
        status: ExamSessionStatus.IN_PROGRESS,
        expiresAt: new Date(Date.now() - 5000), // Expired 5 seconds ago
        answers: [],
        totalQuestions: 4,
        passingScorePercent: 75,
        driverProfile: mockDriver,
        application: mockApplication,
      });
      prisma.examinationRecord.create.mockResolvedValue({ id: 'rec-auto-1' });
      prisma.examSession.update.mockResolvedValue({
        id: 'session-1',
        status: ExamSessionStatus.TIMED_OUT,
        scorePercent: 0,
        outcome: ExamOutcome.FAIL,
      });

      await expect(
        service.saveAnswer('session-1', {
          questionId: 'q-sign-1',
          selectedOptionId: 'A',
        }),
      ).rejects.toThrow('Exam session time has expired.');
    });
  });

  describe('submitAndGrade', () => {
    it('calculates score percent, records PASS, and creates locked ExaminationRecord', async () => {
      const activeSession = {
        id: 'session-1',
        driverProfileId: mockDriver.id,
        applicationId: mockApplication.id,
        categoryCode: 'CAT-LV',
        status: ExamSessionStatus.IN_PROGRESS,
        durationMinutes: 45,
        totalQuestions: 4,
        passingScorePercent: 75,
        violationCount: 0,
        examinerUserId: mockExaminer.id,
        answers: [
          // 3 out of 4 correct -> 75% -> PASS
          { selectedOptionId: 'A', question: mockQuestions[0] }, // Correct (A)
          { selectedOptionId: 'A', question: mockQuestions[1] }, // Correct (A)
          { selectedOptionId: 'A', question: mockQuestions[2] }, // Correct (A)
          { selectedOptionId: 'B', question: mockQuestions[3] }, // Incorrect (Correct is A)
        ],
        driverProfile: mockDriver,
        application: mockApplication,
      };

      prisma.examSession.findUnique.mockResolvedValue(activeSession);
      prisma.examinationRecord.create.mockResolvedValue({ id: 'locked-record-1' });
      prisma.examSession.update.mockResolvedValue({
        ...activeSession,
        status: ExamSessionStatus.SUBMITTED,
        scorePercent: 75,
        outcome: ExamOutcome.PASS,
        examinationRecordId: 'locked-record-1',
      });
      prisma.examinationRecord.findMany.mockResolvedValue([]);

      const result = await service.submitAndGrade('session-1');

      expect(result.scorePercent).toBe(75);
      expect(result.outcome).toBe(ExamOutcome.PASS);
      expect(result.totalCorrect).toBe(3);
      expect(result.totalQuestions).toBe(4);

      expect(prisma.examinationRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            driverProfileId: mockDriver.id,
            applicationId: mockApplication.id,
            categoryCode: 'CAT-LV',
            scorePercent: 75,
            outcome: ExamOutcome.PASS,
            isLocked: true,
          }),
        }),
      );
    });

    it('records FAIL when score is below 75%', async () => {
      const activeSession = {
        id: 'session-fail',
        driverProfileId: mockDriver.id,
        applicationId: mockApplication.id,
        categoryCode: 'CAT-LV',
        status: ExamSessionStatus.IN_PROGRESS,
        durationMinutes: 45,
        totalQuestions: 4,
        passingScorePercent: 75,
        violationCount: 2,
        examinerUserId: mockExaminer.id,
        answers: [
          // 2 out of 4 correct -> 50% -> FAIL
          { selectedOptionId: 'A', question: mockQuestions[0] }, // Correct
          { selectedOptionId: 'A', question: mockQuestions[1] }, // Correct
          { selectedOptionId: 'B', question: mockQuestions[2] }, // Incorrect
          { selectedOptionId: 'B', question: mockQuestions[3] }, // Incorrect
        ],
        driverProfile: mockDriver,
        application: mockApplication,
      };

      prisma.examSession.findUnique.mockResolvedValue(activeSession);
      prisma.examinationRecord.create.mockResolvedValue({ id: 'locked-record-fail' });
      prisma.examSession.update.mockResolvedValue({
        ...activeSession,
        status: ExamSessionStatus.SUBMITTED,
        scorePercent: 50,
        outcome: ExamOutcome.FAIL,
      });

      const result = await service.submitAndGrade('session-fail');

      expect(result.scorePercent).toBe(50);
      expect(result.outcome).toBe(ExamOutcome.FAIL);
      expect(result.totalCorrect).toBe(2);
    });
  });

  describe('recordViolation', () => {
    it('increments violationCount on the session', async () => {
      prisma.examSession.findUnique.mockResolvedValue({
        id: 'session-1',
        status: ExamSessionStatus.IN_PROGRESS,
      });
      prisma.examSession.update.mockResolvedValue({
        id: 'session-1',
        violationCount: 1,
      });

      const res = await service.recordViolation('session-1', { reason: 'FULLSCREEN_EXIT' });
      expect(res.success).toBe(true);
      expect(res.violationCount).toBe(1);
    });
  });

  describe('checkCandidateActiveSession', () => {
    it('returns candidate pending application and eligible categories when no active session', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.examSession.findFirst.mockResolvedValue(null);
      prisma.application.findMany.mockResolvedValue([
        {
          id: 'app-sp-1',
          applicationNumber: 'APP-2026-00235',
          status: ApplicationStatus.EXAM_PENDING,
          requestedCategories: [
            { category: { code: 'CAT-SP', name: 'Specialized Vehicle' } },
          ],
          examRecords: [],
        },
      ]);

      const result = await service.checkCandidateActiveSession(mockDriver.serviceNumber);

      expect(result.hasActiveSession).toBe(false);
      expect(result.candidate.id).toBe(mockDriver.id);
      expect(result.eligibleCategories).toEqual(['CAT-SP']);
      expect(result.categoryCode).toBe('CAT-SP');
      expect(result.canTakeExam).toBe(true);
      expect(result.pendingApplication?.applicationNumber).toBe('APP-2026-00235');
    });

    it('returns hasActiveSession true when candidate is actively taking an exam', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.examSession.findFirst.mockResolvedValue({
        id: 'active-session-1',
        categoryCode: 'CAT-SP',
        durationMinutes: 45,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });
      prisma.application.findMany.mockResolvedValue([]);

      const result = await service.checkCandidateActiveSession(mockDriver.serviceNumber);

      expect(result.hasActiveSession).toBe(true);
      expect(result.sessionId).toBe('active-session-1');
      expect(result.categoryCode).toBe('CAT-SP');
      expect(result.remainingSeconds).toBeGreaterThan(0);
    });
  });
});
