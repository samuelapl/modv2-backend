import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ExamTopicCategory } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ExamBankService } from './exam-bank.service';

const mockPrisma = {
  examQuestion: {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  examTopicQuota: {
    findMany: jest.fn(),
    upsert: jest.fn(),
  },
  $transaction: jest.fn((promises) => Promise.all(promises)),
};

describe('ExamBankService', () => {
  let service: ExamBankService;

  beforeEach(async () => {
    jest.clearAllMocks();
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
        { id: 'q1', code: 'Q-01', topicCategory: ExamTopicCategory.ROAD_SIGNS },
      ]);
      mockPrisma.examQuestion.count.mockResolvedValue(1);

      const res = await service.findQuestions({
        page: 1,
        limit: 10,
        categoryCode: 'CAT-LV',
        topicCategory: ExamTopicCategory.ROAD_SIGNS,
      });

      expect(res.items).toHaveLength(1);
      expect(res.total).toBe(1);
      expect(res.totalPages).toBe(1);
      expect(mockPrisma.examQuestion.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            categoryCode: 'CAT-LV',
            topicCategory: ExamTopicCategory.ROAD_SIGNS,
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
      topicCategory: ExamTopicCategory.ROAD_SIGNS,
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

  describe('getTopicQuotas', () => {
    it('returns default 4 topics with 10 questions each if none configured', async () => {
      mockPrisma.examTopicQuota.findMany.mockResolvedValue([]);

      const quotas = await service.getTopicQuotas('CAT-LV');
      expect(quotas).toHaveLength(4);
      expect(quotas.every((q) => q.questionCount === 10)).toBe(true);
    });

    it('merges stored quotas with default topics', async () => {
      mockPrisma.examTopicQuota.findMany.mockResolvedValue([
        { categoryCode: 'CAT-LV', topicCategory: ExamTopicCategory.ROAD_SIGNS, questionCount: 15 },
      ]);

      const quotas = await service.getTopicQuotas('CAT-LV');
      const signs = quotas.find((q) => q.topicCategory === ExamTopicCategory.ROAD_SIGNS);
      expect(signs?.questionCount).toBe(15);
    });
  });

  describe('getNextCode', () => {
    it('returns Q-SIGN-001 when no questions exist for ROAD_SIGNS', async () => {
      mockPrisma.examQuestion.findMany.mockResolvedValue([]);

      const res = await service.getNextCode(ExamTopicCategory.ROAD_SIGNS);
      expect(res.code).toBe('Q-SIGN-001');
    });

    it('increments the highest existing code suffix for a topic category', async () => {
      mockPrisma.examQuestion.findMany.mockResolvedValue([
        { code: 'Q-SIGN-001' },
        { code: 'Q-SIGN-004' },
      ]);

      const res = await service.getNextCode(ExamTopicCategory.ROAD_SIGNS);
      expect(res.code).toBe('Q-SIGN-005');
    });
  });
});
