import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { QueryExamQuestionsDto } from './dto/query-exam-questions.dto';
import { UpdateExamQuestionDto } from './dto/update-exam-question.dto';
import { UpdateExamQuotasDto } from './dto/update-exam-quotas.dto';
import { CreateExamTopicDto } from './dto/create-exam-topic.dto';
import { UpdateExamTopicDto } from './dto/update-exam-topic.dto';

export const BASELINE_TOPICS = [
  {
    code: 'ROAD_SIGNS',
    order: 1,
    icon: 'ShieldAlert',
    color: 'sky',
    name: {
      en: 'Road Signs & Signals',
      am: 'የመንገድ ምልክቶችና ማሳወቂያዎች',
      om: 'Asxaa fi Mallattoolee Daandii',
      ti: 'ናይ መንገዲ ምልክታትን ምልክታትን',
    },
    description: {
      en: 'Regulatory, warning, and priority road signs.',
      am: 'የቁጥጥር፣ የማስጠንቀቂያ እና የቅድሚያ የመንገድ ምልክቶች።',
      om: 'Mallattoolee seeraa, akeekkachiisaa fi dursa daandii.',
      ti: 'ናይ ምቁጽጻር፡ መተሓሳሰቢን ቅድሚትን ናይ መንገዲ ምልክታት።',
    },
  },
  {
    code: 'TRAFFIC_RULES',
    order: 2,
    icon: 'BookOpen',
    color: 'violet',
    name: {
      en: 'Traffic Rules & Right of Way',
      am: 'የትራፊክ ደንቦችና ቅድሚያ የመስጠት መብት',
      om: 'Seera Tiraafikaa fi Mirga Dursi Kennuu',
      ti: 'ሕግታት ትራፊክን መሰል ቅድሚትን',
    },
    description: {
      en: 'Speed limits, lane discipline, and intersection rules.',
      am: 'የፍጥነት ወሰን፣ የመስመር ዲሲፕሊን እና የመስቀለኛ መንገድ ደንቦች።',
      om: 'Dangeffama ariitii, sirna sararaa fi seera qaxxaamuraa.',
      ti: 'ወሰን ፍጥነት፡ ስርዓት መስመርን ሕግታት መስቀላዊ መንገዲን።',
    },
  },
  {
    code: 'SAFETY_MECHANICS',
    order: 3,
    icon: 'Wrench',
    color: 'amber',
    name: {
      en: 'Vehicle Mechanics & Safety',
      am: 'የተሽከርካሪ ሜካኒክስና ደህንነት',
      om: 'Makaaniksii fi Nageenya Konkolaataa',
      ti: 'ሜካኒክስ ተሽከርካሪን ድሕንነትን',
    },
    description: {
      en: 'Braking systems, preventive maintenance, and tire safety.',
      am: 'የፍሬን ስርዓቶች፣ የቅድመ ጥገና እና የጎማ ደህንነት።',
      om: 'Sirna firiinii, suphaa dursaa fi nageenya gommaa.',
      ti: 'ስርዓት ፍሬን፡ ቅድመ ምክልኻል ጽገናን ድሕንነት ጎማን።',
    },
  },
  {
    code: 'MILITARY_REGULATIONS',
    order: 4,
    icon: 'Shield',
    color: 'emerald',
    name: {
      en: 'Military Convoys & Tactics',
      am: 'የወታደራዊ ኮንቮይና ታክቲክ መመሪያዎች',
      om: 'Kolonii Waraanaa fi Taktika Daandii',
      ti: 'ወተሃደራዊ ኮንቮይን ታክቲካዊ መምርሒታትን',
    },
    description: {
      en: 'Blackout driving, convoy discipline, and defense protocols.',
      am: 'የጨለማ ጉዞ፣ የኮንቮይ ዲሲፕሊን እና የመከላከያ ደንቦች።',
      om: 'Konkolaachisa dukkanaa, sirna kolonii fi dambiiwwan ittisaa.',
      ti: 'ናይ ጸልማት ጉዕዞ፡ ስርዓት ኮንቮይን ናይ ምክልኻል ፕሮቶኮላትን።',
    },
  },
];

const TOPIC_PREFIX_MAP: Record<string, string> = {
  ROAD_SIGNS: 'Q-SIGN',
  TRAFFIC_RULES: 'Q-RULE',
  SAFETY_MECHANICS: 'Q-SAFE',
  MILITARY_REGULATIONS: 'Q-MIL',
};

export function allocateEquallyTo100(count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(100 / count);
  const remainder = 100 % count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

@Injectable()
export class ExamBankService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------
  // Topic Management (Dynamic Add, Update, Delete with Auto-Rebalancing)
  // ---------------------------------------------------------------------------

  async listTopics() {
    let topics = await this.prisma.examTopic.findMany({
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });

    if (topics.length === 0) {
      for (const bt of BASELINE_TOPICS) {
        await this.prisma.examTopic.upsert({
          where: { code: bt.code },
          create: bt,
          update: {},
        });
      }
      topics = await this.prisma.examTopic.findMany({
        orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      });
    }

    const questionCounts = await this.prisma.examQuestion.groupBy({
      by: ['topicCategory'],
      _count: { id: true },
    });

    const countMap = new Map(questionCounts.map((qc) => [qc.topicCategory, qc._count.id]));

    return topics.map((t) => ({
      ...t,
      questionsCount: countMap.get(t.code) || 0,
    }));
  }

  async createTopic(dto: CreateExamTopicDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.examTopic.findUnique({
      where: { code },
    });
    if (existing) {
      throw new ConflictException(`Topic with code '${code}' already exists`);
    }

    const created = await this.prisma.examTopic.create({
      data: {
        code,
        name: dto.name as any,
        description: dto.description as any,
        icon: dto.icon || 'BookOpen',
        color: dto.color || 'sky',
        order: dto.order ?? 0,
        isActive: dto.isActive ?? true,
      },
    });

    // Automatically reallocate quotas across all categories to strictly sum to 100%
    await this.autoRebalanceQuotas();

    return created;
  }

  async updateTopic(id: string, dto: UpdateExamTopicDto) {
    const topic = await this.prisma.examTopic.findUnique({ where: { id } });
    if (!topic) {
      throw new NotFoundException(`Topic with ID ${id} not found`);
    }

    const updated = await this.prisma.examTopic.update({
      where: { id },
      data: {
        name: dto.name ? (dto.name as any) : undefined,
        description: dto.description !== undefined ? (dto.description as any) : undefined,
        icon: dto.icon,
        color: dto.color,
        order: dto.order,
        isActive: dto.isActive,
      },
    });

    if (dto.isActive !== undefined && dto.isActive !== topic.isActive) {
      await this.autoRebalanceQuotas();
    }

    return updated;
  }

  async deleteTopic(id: string) {
    const topic = await this.prisma.examTopic.findUnique({ where: { id } });
    if (!topic) {
      throw new NotFoundException(`Topic with ID ${id} not found`);
    }

    const questionCount = await this.prisma.examQuestion.count({
      where: { topicCategory: topic.code },
    });
    if (questionCount > 0) {
      throw new ConflictException(
        `Cannot delete topic '${topic.code}' because ${questionCount} question(s) are assigned to it. Please reassign or delete these questions first.`,
      );
    }

    await this.prisma.examTopicQuota.deleteMany({
      where: { topicCategory: topic.code },
    });

    await this.prisma.examTopic.delete({ where: { id } });

    // Automatically reallocate quotas across all categories for remaining active topics
    await this.autoRebalanceQuotas();

    return { success: true, deletedCode: topic.code };
  }

  private async autoRebalanceQuotas() {
    const activeTopics = await this.prisma.examTopic.findMany({
      where: { isActive: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });

    if (activeTopics.length === 0) return;

    // Discover any categories that have had quotas configured
    const distinctCategories = await this.prisma.examTopicQuota.findMany({
      select: { categoryCode: true },
      distinct: ['categoryCode'],
    });

    const categoryCodes = new Set(distinctCategories.map((c) => c.categoryCode));
    categoryCodes.add('COMMON');

    const percentages = allocateEquallyTo100(activeTopics.length);

    for (const cat of categoryCodes) {
      for (let i = 0; i < activeTopics.length; i++) {
        const topic = activeTopics[i];
        const pct = percentages[i];
        const qCount = Math.max(1, Math.round((pct / 100) * 40));

        await this.prisma.examTopicQuota.upsert({
          where: {
            categoryCode_topicCategory: {
              categoryCode: cat,
              topicCategory: topic.code,
            },
          },
          create: {
            categoryCode: cat,
            topicCategory: topic.code,
            percentage: pct,
            questionCount: qCount,
          },
          update: {
            percentage: pct,
            questionCount: qCount,
          },
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Question Bank Queries & CRUD
  // ---------------------------------------------------------------------------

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

  async getNextCode(topicCategory: string): Promise<{ code: string }> {
    const knownPrefix = TOPIC_PREFIX_MAP[topicCategory];
    const prefix =
      knownPrefix ||
      (topicCategory.startsWith('Q-')
        ? topicCategory
        : `Q-${topicCategory.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase()}`);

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

    const nextNum = String(maxNum + 1).padStart(3, '0');
    return { code: `${prefix}-${nextNum}` };
  }

  async createQuestion(dto: CreateExamQuestionDto, authorId: string) {
    this.validateOptions(dto.options, dto.correctOptionId);

    let code = dto.code;
    if (!code) {
      const gen = await this.getNextCode(dto.topicCategory);
      code = gen.code;
    }

    const existing = await this.prisma.examQuestion.findUnique({
      where: { code },
    });
    if (existing) {
      throw new ConflictException(`Question with code ${code} already exists`);
    }

    return this.prisma.examQuestion.create({
      data: {
        code,
        categoryCode: dto.categoryCode?.toUpperCase() || 'COMMON',
        topicCategory: dto.topicCategory,
        questionText: dto.questionText as any,
        questionImageUrl: dto.questionImageUrl || null,
        options: dto.options as any,
        correctOptionId: dto.correctOptionId,
        optionLayout: dto.optionLayout || 'LIST',
        explanation: dto.explanation ? (dto.explanation as any) : Prisma.DbNull,
        points: dto.points || 1,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
        createdById: authorId,
      },
    });
  }

  async updateQuestion(id: string, dto: UpdateExamQuestionDto) {
    const question = await this.findQuestionById(id);

    if (dto.options && dto.correctOptionId) {
      this.validateOptions(dto.options, dto.correctOptionId);
    } else if (dto.options) {
      this.validateOptions(dto.options, question.correctOptionId);
    } else if (dto.correctOptionId) {
      this.validateOptions(question.options as any[], dto.correctOptionId);
    }

    return this.prisma.examQuestion.update({
      where: { id },
      data: {
        categoryCode: dto.categoryCode?.toUpperCase(),
        topicCategory: dto.topicCategory,
        questionText: dto.questionText as any,
        questionImageUrl: dto.questionImageUrl !== undefined ? dto.questionImageUrl : undefined,
        options: dto.options as any,
        correctOptionId: dto.correctOptionId,
        optionLayout: dto.optionLayout,
        explanation: dto.explanation !== undefined ? (dto.explanation as any) : undefined,
        points: dto.points,
        isActive: dto.isActive,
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

  // ---------------------------------------------------------------------------
  // Topic Quotas (100% Allocation Guaranteed)
  // ---------------------------------------------------------------------------

  async getTopicQuotas(categoryCode?: string) {
    const cat = categoryCode?.trim().toUpperCase() || 'COMMON';

    let topics = await this.prisma.examTopic.findMany({
      where: { isActive: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });

    if (topics.length === 0) {
      for (const bt of BASELINE_TOPICS) {
        await this.prisma.examTopic.upsert({
          where: { code: bt.code },
          create: bt,
          update: {},
        });
      }
      topics = await this.prisma.examTopic.findMany({
        where: { isActive: true },
        orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      });
    }

    const saved = await this.prisma.examTopicQuota.findMany({
      where: { categoryCode: cat },
    });

    const savedMap = new Map(saved.map((s) => [s.topicCategory, s]));
    const defaultPercents = allocateEquallyTo100(topics.length);

    const totalSavedPct = topics.reduce((sum, t) => sum + (savedMap.get(t.code)?.percentage || 0), 0);
    const useSaved = totalSavedPct === 100;

    return topics.map((topic, idx) => {
      const s = savedMap.get(topic.code);
      const percentage = useSaved && s ? s.percentage : defaultPercents[idx];
      const questionCount = s?.questionCount ?? Math.max(1, Math.round((percentage / 100) * 40));

      return {
        categoryCode: cat,
        topicCategory: topic.code,
        percentage,
        questionCount,
        topic,
      };
    });
  }

  async updateTopicQuotas(dto: UpdateExamQuotasDto) {
    if (!dto.quotas || dto.quotas.length === 0) {
      throw new BadRequestException('Quotas list cannot be empty');
    }

    const totalPct = dto.quotas.reduce((sum, q) => sum + (q.percentage || 0), 0);
    if (totalPct !== 100) {
      throw new BadRequestException(
        `Total percentage allocation must equal exactly 100%. Current total: ${totalPct}%`,
      );
    }

    const updates = dto.quotas.map((q) => {
      const cat = (q.categoryCode || dto.categoryCode || 'COMMON').trim().toUpperCase();
      const count = q.questionCount ?? Math.max(1, Math.round((q.percentage / 100) * 40));
      return this.prisma.examTopicQuota.upsert({
        where: {
          categoryCode_topicCategory: {
            categoryCode: cat,
            topicCategory: q.topicCategory,
          },
        },
        create: {
          categoryCode: cat,
          topicCategory: q.topicCategory,
          percentage: q.percentage,
          questionCount: count,
        },
        update: {
          percentage: q.percentage,
          questionCount: count,
        },
      });
    });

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
