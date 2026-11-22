import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExamTopicCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { QueryExamQuestionsDto } from './dto/query-exam-questions.dto';
import { UpdateExamQuestionDto } from './dto/update-exam-question.dto';
import { UpdateExamQuotasDto } from './dto/update-exam-quotas.dto';

const DEFAULT_TOPICS: ExamTopicCategory[] = [
  ExamTopicCategory.ROAD_SIGNS,
  ExamTopicCategory.TRAFFIC_RULES,
  ExamTopicCategory.SAFETY_MECHANICS,
  ExamTopicCategory.MILITARY_REGULATIONS,
];

const TOPIC_PREFIX_MAP: Record<ExamTopicCategory, string> = {
  ROAD_SIGNS: 'Q-SIGN',
  TRAFFIC_RULES: 'Q-RULE',
  SAFETY_MECHANICS: 'Q-SAFE',
  MILITARY_REGULATIONS: 'Q-MIL',
};

@Injectable()
export class ExamBankService {
  constructor(private readonly prisma: PrismaService) {}

  async findQuestions(query: QueryExamQuestionsDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ExamQuestionWhereInput = {};

    if (query.categoryCode) {
      where.categoryCode = query.categoryCode.toUpperCase();
    }

    if (query.topicCategory) {
      where.topicCategory = query.topicCategory;
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      where.OR = [
        { code: { contains: q, mode: 'insensitive' } },
        { questionText: { path: ['en'], string_contains: q } },
        { questionText: { path: ['am'], string_contains: q } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.examQuestion.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ topicCategory: 'asc' }, { code: 'asc' }],
        include: {
          createdBy: {
            select: { id: true, fullName: true, serviceNumber: true },
          },
        },
      }),
      this.prisma.examQuestion.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findQuestionById(id: string) {
    const question = await this.prisma.examQuestion.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, fullName: true, serviceNumber: true },
        },
      },
    });

    if (!question) {
      throw new NotFoundException(`Question with ID ${id} not found`);
    }

    return question;
  }

  async getNextCode(topicCategory: ExamTopicCategory): Promise<{ code: string }> {
    const prefix = TOPIC_PREFIX_MAP[topicCategory] || 'Q-GEN';

    const questions = await this.prisma.examQuestion.findMany({
      where: {
        code: {
          startsWith: prefix,
          mode: 'insensitive',
        },
      },
      select: { code: true },
    });

    let maxNum = 0;
    for (const q of questions) {
      const match = q.code.match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }

    const nextCode = `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
    return { code: nextCode };
  }

  async createQuestion(dto: CreateExamQuestionDto, userId: string) {
    let code = dto.code ? dto.code.trim().toUpperCase() : '';
    if (!code) {
      const next = await this.getNextCode(dto.topicCategory);
      code = next.code;
    }

    const existing = await this.prisma.examQuestion.findUnique({
      where: { code },
    });
    if (existing) {
      throw new ConflictException(`Question with code ${code} already exists`);
    }

    // Validate options
    this.validateOptions(dto.options, dto.correctOptionId);

    const categoryCode = dto.categoryCode ? dto.categoryCode.trim().toUpperCase() : 'COMMON';
    const points = dto.points !== undefined && dto.points !== null ? dto.points : 20;

    return this.prisma.examQuestion.create({
      data: {
        code,
        categoryCode,
        topicCategory: dto.topicCategory,
        questionText: dto.questionText as any,
        questionImageUrl: dto.questionImageUrl || null,
        options: dto.options as any,
        correctOptionId: dto.correctOptionId.trim().toUpperCase(),
        explanation: (dto.explanation as any) || null,
        points,
        isActive: dto.isActive ?? true,
        createdById: userId,
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true, serviceNumber: true },
        },
      },
    });
  }

  async updateQuestion(id: string, dto: UpdateExamQuestionDto) {
    await this.findQuestionById(id);

    if (dto.code) {
      const code = dto.code.trim().toUpperCase();
      const existing = await this.prisma.examQuestion.findFirst({
        where: { code, id: { not: id } },
      });
      if (existing) {
        throw new ConflictException(`Question with code ${code} already exists`);
      }
    }

    if (dto.options && dto.correctOptionId) {
      this.validateOptions(dto.options, dto.correctOptionId);
    }

    return this.prisma.examQuestion.update({
      where: { id },
      data: {
        code: dto.code ? dto.code.trim().toUpperCase() : undefined,
        categoryCode: dto.categoryCode ? dto.categoryCode.trim().toUpperCase() : undefined,
        topicCategory: dto.topicCategory,
        questionText: dto.questionText ? (dto.questionText as any) : undefined,
        questionImageUrl: dto.questionImageUrl !== undefined ? dto.questionImageUrl : undefined,
        options: dto.options ? (dto.options as any) : undefined,
        correctOptionId: dto.correctOptionId ? dto.correctOptionId.trim().toUpperCase() : undefined,
        explanation: dto.explanation !== undefined ? (dto.explanation as any) : undefined,
        points: dto.points,
        isActive: dto.isActive,
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true, serviceNumber: true },
        },
      },
    });
  }

  async toggleActive(id: string) {
    const q = await this.findQuestionById(id);
    return this.prisma.examQuestion.update({
      where: { id },
      data: { isActive: !q.isActive },
    });
  }

  async deleteQuestion(id: string) {
    await this.findQuestionById(id);
    return this.prisma.examQuestion.delete({ where: { id } });
  }

  async getTopicQuotas(categoryCode?: string) {
    const cat = categoryCode?.trim().toUpperCase() || 'COMMON';
    const saved = await this.prisma.examTopicQuota.findMany({
      where: { categoryCode: cat },
    });

    const savedMap = new Map(saved.map((s) => [s.topicCategory, s.questionCount]));

    return DEFAULT_TOPICS.map((topic) => ({
      categoryCode: cat,
      topicCategory: topic,
      questionCount: savedMap.get(topic) ?? 10,
    }));
  }

  async updateTopicQuotas(dto: UpdateExamQuotasDto) {
    const updates = dto.quotas.map((q) =>
      this.prisma.examTopicQuota.upsert({
        where: {
          categoryCode_topicCategory: {
            categoryCode: q.categoryCode.trim().toUpperCase(),
            topicCategory: q.topicCategory,
          },
        },
        create: {
          categoryCode: q.categoryCode.trim().toUpperCase(),
          topicCategory: q.topicCategory,
          questionCount: q.questionCount,
        },
        update: {
          questionCount: q.questionCount,
        },
      }),
    );

    return this.prisma.$transaction(updates);
  }

  private validateOptions(options: any[], correctOptionId: string) {
    if (!Array.isArray(options) || options.length < 2) {
      throw new ConflictException('Questions must have at least 2 options');
    }
    const optionIds = new Set(options.map((o) => o.id));
    if (!optionIds.has(correctOptionId)) {
      throw new ConflictException(`Correct option ${correctOptionId} does not match any provided option`);
    }
  }
}
