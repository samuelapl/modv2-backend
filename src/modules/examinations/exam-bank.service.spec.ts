import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { BASELINE_TOPICS, ExamBankService } from './exam-bank.service';

const mockPrisma = {
  examTopic: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    upsert: jest.fn(),
  },
  examQuestion: {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    groupBy: jest.fn(),
  },
  examTopicQuota: {
    findMany: jest.fn(),
    upsert: jest.fn(),
    deleteMany: jest.fn(),
  },
  $transaction: jest.fn((promises) => Promise.all(promises)),
};

describe('ExamBankService', () => {
  let service: ExamBankService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma.examTopic.findMany.mockResolvedValue(BASELINE_TOPICS.map((t) => ({ ...t, isActive: true })));
    mockPrisma.examQuestion.groupBy.mockResolvedValue([]);
    mockPrisma.examTopicQuota.findMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExamBankService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ExamBankService>(ExamBankService);
  });

  describe('findQuestions', () => {
    it('returns paginated questions matching filter', async () => {
      mockPrisma.examQuestion.findMany.mockResolvedValue([
        { id: 'q1', code: 'Q-01', topicCategory: 'ROAD_SIGNS' },
      ]);
      mockPrisma.examQuestion.count.mockResolvedValue(1);

      const res = await service.findQuestions({
        page: 1,
        limit: 10,
        categoryCode: 'CAT-LV',
        topicCategory: 'ROAD_SIGNS',
      });

      expect(res.items).toHaveLength(1);
      expect(res.total).toBe(1);
      expect(res.totalPages).toBe(1);
      expect(mockPrisma.examQuestion.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            categoryCode: 'CAT-LV',
            topicCategory: 'ROAD_SIGNS',
          },
          skip: 0,
          take: 10,
        }),
      );
    });
  });

  describe('createQuestion', () => {
    const validDto = {
      code: 'Q-SIGNS-001',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS',
      questionText: { en: 'What does a red circle mean?', am: 'ቀይ ክብ ምን ያመለክታል?' },
      options: [
        { id: 'A', text: { en: 'Prohibition', am: 'ክልከላ' } },
        { id: 'B', text: { en: 'Warning', am: 'ማስጠንቀቂያ' } },
        { id: 'C', text: { en: 'Information', am: 'መረጃ' } },
        { id: 'D', text: { en: 'Priority', am: 'ቅድሚያ' } },
      ],
      correctOptionId: 'A',
      explanation: { en: 'Red circle indicates a prohibition.', am: 'ቀይ ክብ ክልከላን ያሳያል' },
      points: 1,
    };

    it('creates an exam question successfully', async () => {
      mockPrisma.examQuestion.findUnique.mockResolvedValue(null);
      mockPrisma.examQuestion.create.mockResolvedValue({
        id: 'new-id',
        ...validDto,
      });

      const res = await service.createQuestion(validDto as any, 'user-1');
      expect(res.id).toBe('new-id');
      expect(mockPrisma.examQuestion.create).toHaveBeenCalled();
    });

    it('throws ConflictException if question code already exists', async () => {
      mockPrisma.examQuestion.findUnique.mockResolvedValue({ id: 'existing' });

      await expect(service.createQuestion(validDto as any, 'user-1')).rejects.toThrow(
        ConflictException,
      );
    });

    it('throws ConflictException if correctOptionId does not match any option', async () => {
      mockPrisma.examQuestion.findUnique.mockResolvedValue(null);
      const invalid = { ...validDto, correctOptionId: 'Z' };

      await expect(service.createQuestion(invalid as any, 'user-1')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('toggleActive', () => {
    it('inverts active status', async () => {
      mockPrisma.examQuestion.findUnique.mockResolvedValue({ id: 'q1', isActive: true });
      mockPrisma.examQuestion.update.mockResolvedValue({ id: 'q1', isActive: false });

      const res = await service.toggleActive('q1');
      expect(res.isActive).toBe(false);
      expect(mockPrisma.examQuestion.update).toHaveBeenCalledWith({
        where: { id: 'q1' },
        data: { isActive: false },
      });
    });
  });

  describe('topics management', () => {
    it('lists topics with question counts', async () => {
      mockPrisma.examTopic.findMany.mockResolvedValue([
        { id: 't1', code: 'ROAD_SIGNS', name: { en: 'Road Signs' }, isActive: true, order: 1 },
      ]);
      mockPrisma.examQuestion.groupBy.mockResolvedValue([
        { topicCategory: 'ROAD_SIGNS', _count: { id: 12 } },
      ]);

      const topics = await service.listTopics();
      expect(topics).toHaveLength(1);
      expect(topics[0].code).toBe('ROAD_SIGNS');
      expect(topics[0].questionsCount).toBe(12);
    });

    it('creates new topic and automatically reallocates quotas to 100%', async () => {
      mockPrisma.examTopic.findUnique.mockResolvedValue(null);
      mockPrisma.examTopic.create.mockResolvedValue({
        id: 't-new',
        code: 'FIRST_AID',
        name: { en: 'First Aid' },
        isActive: true,
      });

      // After adding, there are 5 active topics
      const fiveTopics = [
        ...BASELINE_TOPICS.map((t) => ({ ...t, isActive: true })),
        { code: 'FIRST_AID', isActive: true, order: 5 },
      ];
      mockPrisma.examTopic.findMany.mockResolvedValue(fiveTopics);
      mockPrisma.examTopicQuota.findMany.mockResolvedValue([{ categoryCode: 'COMMON' }]);

      await service.createTopic({
        code: 'FIRST_AID',
        name: { en: 'First Aid' },
      });

      expect(mockPrisma.examTopic.create).toHaveBeenCalled();
      // Should upsert quotas for 5 topics with 20% each (sum = 100%)
      expect(mockPrisma.examTopicQuota.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            percentage: 20,
          }),
        }),
      );
    });

    it('prevents deleting a topic if questions are assigned to it', async () => {
      mockPrisma.examTopic.findUnique.mockResolvedValue({ id: 't1', code: 'ROAD_SIGNS' });
      mockPrisma.examQuestion.count.mockResolvedValue(5);

      await expect(service.deleteTopic('t1')).rejects.toThrow(ConflictException);
    });

    it('deletes topic and reallocates quotas when no questions assigned', async () => {
      mockPrisma.examTopic.findUnique.mockResolvedValue({ id: 't1', code: 'DEFENSIVE' });
      mockPrisma.examQuestion.count.mockResolvedValue(0);
      mockPrisma.examTopic.findMany.mockResolvedValue(BASELINE_TOPICS.map((t) => ({ ...t, isActive: true })));

      const res = await service.deleteTopic('t1');
      expect(res.success).toBe(true);
      expect(mockPrisma.examTopic.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
      expect(mockPrisma.examTopicQuota.deleteMany).toHaveBeenCalledWith({
        where: { topicCategory: 'DEFENSIVE' },
      });
    });
  });

  describe('getTopicQuotas and updateTopicQuotas', () => {
    it('returns quotas totaling 100% across active topics', async () => {
      const quotas = await service.getTopicQuotas('CAT-LV');
      expect(quotas).toHaveLength(4);
      const totalPct = quotas.reduce((sum, q) => sum + q.percentage, 0);
      expect(totalPct).toBe(100);
    });

    it('rejects quota update if sum does not equal 100%', async () => {
      const invalidQuotas = {
        quotas: [
          { categoryCode: 'COMMON', topicCategory: 'ROAD_SIGNS', percentage: 30 },
          { categoryCode: 'COMMON', topicCategory: 'TRAFFIC_RULES', percentage: 40 },
        ],
      };

      await expect(service.updateTopicQuotas(invalidQuotas as any)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('accepts and saves quotas when sum equals exactly 100%', async () => {
      const validQuotas = {
        quotas: [
          { categoryCode: 'COMMON', topicCategory: 'ROAD_SIGNS', percentage: 25 },
          { categoryCode: 'COMMON', topicCategory: 'TRAFFIC_RULES', percentage: 25 },
          { categoryCode: 'COMMON', topicCategory: 'SAFETY_MECHANICS', percentage: 25 },
          { categoryCode: 'COMMON', topicCategory: 'MILITARY_REGULATIONS', percentage: 25 },
        ],
      };

      await service.updateTopicQuotas(validQuotas as any);
      expect(mockPrisma.examTopicQuota.upsert).toHaveBeenCalledTimes(4);
    });
  });

  describe('getNextCode', () => {
    it('returns Q-SIGN-001 when no questions exist for ROAD_SIGNS', async () => {
      mockPrisma.examQuestion.findMany.mockResolvedValue([]);

      const res = await service.getNextCode('ROAD_SIGNS');
      expect(res.code).toBe('Q-SIGN-001');
    });

    it('increments the highest existing code suffix for a topic category', async () => {
      mockPrisma.examQuestion.findMany.mockResolvedValue([
        { code: 'Q-SIGN-001' },
        { code: 'Q-SIGN-004' },
      ]);

      const res = await service.getNextCode('ROAD_SIGNS');
      expect(res.code).toBe('Q-SIGN-005');
    });

    it('generates code for custom dynamic topic', async () => {
      mockPrisma.examQuestion.findMany.mockResolvedValue([]);

      const res = await service.getNextCode('FIRST_AID');
      expect(res.code).toBe('Q-FIRS-001');
    });
  });
});
