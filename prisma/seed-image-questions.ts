import { PrismaClient } from '@prisma/client';
import * as Minio from 'minio';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

const minioClient = new Minio.Client({
  endPoint: process.env.MINIO_ENDPOINT || 'localhost',
  port: Number(process.env.MINIO_PORT || 9004),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'minio_admin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minio_admin_secret_2026',
});

const BUCKET = 'question-images';

const SIGN_FILES = [
  {
    name: 'yield-to-oncoming.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/8/89/Zeichen_208_-_Dem_Gegenverkehr_Vorrang_gew%C3%A4hren%21_600x600%2C_StVO_1992.svg',
  },
  {
    name: 'priority-over-oncoming.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/f/f8/Zeichen_308_-_Vorrang_vor_dem_Gegenverkehr%2C_StVO_1992.svg',
  },
  {
    name: 'yield-sign.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/6/6f/Zeichen_205_-_Vorfahrt_gew%C3%A4hren%21_StVO_1970.svg',
  },
  {
    name: 'stop-sign.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Zeichen_206_-_Halt%21_Vorfahrt_gew%C3%A4hren%21_StVO_2017.svg',
  },
  {
    name: 'roundabout.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/72/Zeichen_215_-_Kreisverkehr%2C_StVO_2000.svg',
  },
  {
    name: 'mandatory-left.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/6/65/Zeichen_209-10_-_Vorgeschriebene_Fahrtrichtung_%28links%29%2C_StVO_1992.svg',
  },
  {
    name: 'mandatory-straight.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/d/d0/Zeichen_209-30_-_vorgeschriebene_Fahrtrichtung_-_geradeaus%2C_StVO_1992.svg',
  },
  {
    name: 'mandatory-right.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/77/Zeichen_209-20_-_Vorgeschriebene_Fahrtrichtung%2C_rechts%2C_StVO_1992.svg',
  },
  {
    name: 'no-trucks.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/9a/Zeichen_253_-_Verbot_f%C3%BCr_Kraftfahrzeuge_mit_einem_zul%C3%A4ssigen_Gesamtgewicht%2C_StVO_1992.svg',
  },
  {
    name: 'no-entry.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/77/Zeichen_267_-_Verbot_der_Einfahrt%2C_StVO_1970.svg',
  },
  {
    name: 'speed-50.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/8/8d/Vienna_Convention_road_sign_C14-V1-50.svg',
  },
  {
    name: 'end-of-restrictions.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/d/d3/Zeichen_282_-_Ende_s%C3%A4mtlicher_Streckenverbote%2C_StVO_1970.svg',
  },
];

async function downloadAndStoreSigns() {
  console.log('Ensuring MinIO bucket exists...');
  const bucketExists = await minioClient.bucketExists(BUCKET);
  if (!bucketExists) {
    await minioClient.makeBucket(BUCKET);
    console.log(`Created bucket: ${BUCKET}`);
  }

  const publicSignsDir = path.resolve(__dirname, '../../frontend/public/signs');
  if (!fs.existsSync(publicSignsDir)) {
    fs.mkdirSync(publicSignsDir, { recursive: true });
  }

  for (const sign of SIGN_FILES) {
    const localFilePath = path.join(publicSignsDir, sign.name);
    let buffer: Buffer;

    if (fs.existsSync(localFilePath) && fs.statSync(localFilePath).size > 0) {
      console.log(`Using cached sign from disk: ${sign.name}`);
      buffer = fs.readFileSync(localFilePath);
    } else {
      console.log(`Downloading ${sign.name}...`);
      await new Promise((r) => setTimeout(r, 1200)); // Rate-limit safety for Wikimedia
      const resp = await fetch(sign.url, {
        headers: {
          'User-Agent': 'MOD-IDLMS-Exam/1.0 (ict-directorate@mod.gov.et)',
        },
      });

      if (!resp.ok) {
        throw new Error(`Failed to download ${sign.name}: ${resp.status} ${resp.statusText}`);
      }

      const arrayBuffer = await resp.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
      fs.writeFileSync(localFilePath, buffer);
    }

    // Upload to MinIO bucket
    const objectKey = `road-signs/${sign.name}`;
    await minioClient.putObject(BUCKET, objectKey, buffer, buffer.length, {
      'Content-Type': 'image/svg+xml',
    });
    console.log(`Uploaded to MinIO: ${BUCKET}/${objectKey} (${buffer.length} bytes)`);
  }
}

async function seedImageQuestionRecords(client: PrismaClient = prisma) {
  console.log('Seeding exam questions with 4 image options...');

  const trnAdminUser = await client.user.findFirst({ where: { email: 'training.admin@mod.gov.et' } });
  const firstUser = await client.user.findFirst();
  const authorId = trnAdminUser?.id || firstUser?.id;

  if (!authorId) {
    throw new Error('No user found in database to set as author.');
  }

  const imageQuestions = [
    {
      code: 'Q-SIGN-IMG-001',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS',
      questionText: {
        en: 'Which of the following signs indicates that oncoming traffic has priority (You must give way to oncoming vehicles)?',
        am: 'ከሚከተሉት ምልክቶች መካከል ከፊት ለሚመጣ ተሽከርካሪ ቅድሚያ መስጠት እንዳለብህ የሚያመለክተው የትኛው ነው?',
        om: 'Mallattoolee armaan gadii keessaa konkolaataa fuulduraa dhufuuf dursa kennisiisu kami?',
        ti: 'ካብዞም ዝስዕቡ ምልክታት ናይ ቅድሚት ንዝመጽእ መኪና ቀዳምነት ክትህብ ዘገድድ ኣየናይ እዩ?',
      },
      options: [
        {
          id: 'A',
          imageUrl: 'road-signs/yield-to-oncoming.svg',
          text: {},
        },
        {
          id: 'B',
          imageUrl: 'road-signs/priority-over-oncoming.svg',
          text: {},
        },
        {
          id: 'C',
          imageUrl: 'road-signs/yield-sign.svg',
          text: {},
        },
        {
          id: 'D',
          imageUrl: 'road-signs/stop-sign.svg',
          text: {},
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Sign A (red circle with red arrow pointing forward) requires you to give way to oncoming traffic. Sign B indicates priority over oncoming traffic.',
        am: 'ምልክት ሀ (ቀይ ቀስት ወደፊት ያለው ቀይ ክብ) ለሚመጣው ተሽከርካሪ ቅድሚያ መስጠት እንዳለብህ ያዛል። ምልክት ለ የቅድሚያ መብት እንዳለህ ያሳያል።',
        om: 'Mallattoon A konkolaataa fuulduraa dhufuuf dursa kennuu qabda jedha.',
        ti: 'ምልክት ሀ ንዝመጽእ መኪና ቀዳምነት ምሃብ ግቡእ ምዃኑ የረድእ።',
      },
      points: 20,
      isActive: true,
    },
    {
      code: 'Q-SIGN-IMG-002',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS',
      questionText: {
        en: 'Which sign indicates a mandatory roundabout ahead where traffic moves in a circular direction?',
        am: 'ክብ አደባባይ መኖሩንና በክብ አቅጣጫ ብቻ መዞር ግዴታ መሆኑን የሚያሳየው ምልክት የትኛው ነው?',
        om: 'Mallattoolee armaan gadii keessaa rundaabawutii fi naanna’anii darbuu kan dirqisiisu kami?',
        ti: 'ናይ ዙርያ ኣደባባይን ብክቢ ምንቅስቓስ ግዴታ ምዃኑን ዘመልክት ምልክት ኣየናይ እዩ?',
      },
      options: [
        {
          id: 'A',
          imageUrl: 'road-signs/roundabout.svg',
          text: {},
        },
        {
          id: 'B',
          imageUrl: 'road-signs/mandatory-left.svg',
          text: {},
        },
        {
          id: 'C',
          imageUrl: 'road-signs/mandatory-straight.svg',
          text: {},
        },
        {
          id: 'D',
          imageUrl: 'road-signs/mandatory-right.svg',
          text: {},
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'The blue circular sign with three rotating white arrows designates a compulsory roundabout junction.',
        am: 'ሰማያዊ ክብ ውስጥ ሶስት ተዘዋዋሪ ቀስቶች ያሉት ምልክት የግዴታ ክብ አደባባይ መሆኑን ያመለክታል።',
        om: 'Mallattoon naanna’uu rundaabawutii agarsiisa.',
        ti: 'ክብ ኣደባባይ ዘመልክት ምልክት እዩ።',
      },
      points: 20,
      isActive: true,
    },
    {
      code: 'Q-SIGN-IMG-003',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS',
      questionText: {
        en: 'Which of the following signs strictly prohibits the entry of heavy military transport trucks or commercial goods vehicles?',
        am: 'ከባድ የጭነትና የኮንቮይ ተሽከርካሪዎች እንዳይገቡ በጥብቅ የተከለከለ መሆኑን የሚያመለክተው የትኛው ነው?',
        om: 'Konkolaattonni fe’umsaa gurguddoon akka hin galle kan dhorku mallattoo kami?',
        ti: 'ከበድቲ መካይን ናይ ጽዕነት ንኸይኣትዋ ዝኽልክል ምልክት ኣየናይ እዩ?',
      },
      options: [
        {
          id: 'A',
          imageUrl: 'road-signs/no-trucks.svg',
          text: {},
        },
        {
          id: 'B',
          imageUrl: 'road-signs/no-entry.svg',
          text: {},
        },
        {
          id: 'C',
          imageUrl: 'road-signs/speed-50.svg',
          text: {},
        },
        {
          id: 'D',
          text: {
            en: 'None of the above',
            am: 'ከላይ ከተጠቀሱት ውስጥ የለም',
            om: 'Kan armaan olii keessaa tokkollee miti',
            ti: 'ካብቶም ላዕሊ ዝተጠቕሱ ዋላ ሓደ ኣይኮነን',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Sign A shows a heavy goods vehicle in a red prohibition circle, prohibiting trucks. Sign B prohibits all entry.',
        am: 'ምልክት ሀ በውስጡ የጭነት መኪና ያለበት ቀይ ክልከላ ክብ ሲሆን የጭነት መኪናዎች እንዳይገቡ ይከለክላል።',
        om: 'Mallattoon A konkolaattota fe’umsaa dhowwa.',
        ti: 'ምልክት ሀ ንናይ ጽዕነት መካይን ዝኽልክል እዩ።',
      },
      points: 20,
      isActive: true,
    },
    {
      code: 'Q-SIGN-IMG-004',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS',
      questionText: {
        en: 'Which of the following signs indicates the end of all speed restrictions and passing prohibitions?',
        am: 'ቀደም ሲል የተጣሉ የፍጥነት ገደቦችና ክልከላዎች በሙሉ ማብቃታቸውን የሚያመለክተው የትኛው ነው?',
        om: 'Mallattoolee armaan gadii keessaa dhuma daangaa saffisaa fi dhorkaa hunda kan agarsiisu kami?',
        ti: 'ኩሎም ናይ ፍጥነት ቀይድታትን ክልከላታትን ምውዳኦም ዘመልክት ምልክት ኣየናይ እዩ?',
      },
      options: [
        {
          id: 'A',
          imageUrl: 'road-signs/end-of-restrictions.svg',
          text: {},
        },
        {
          id: 'B',
          imageUrl: 'road-signs/speed-50.svg',
          text: {},
        },
        {
          id: 'C',
          imageUrl: 'road-signs/no-entry.svg',
          text: {},
        },
        {
          id: 'D',
          imageUrl: 'road-signs/yield-sign.svg',
          text: {},
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'The white circle with black diagonal diagonal stripes cancels all previously posted prohibitions and maximum speed limits.',
        am: 'ነጭ ክብ ላይ ሰያፍ ጥቁር መስመሮች ያሉት ምልክት ቀደም ሲል የተጣሉ ክልከላዎችንና የፍጥነት ገደቦችን በሙሉ ያነሳል።',
        om: 'Mallattoon kun dhuma dhorkaa hunda agarsiisa.',
        ti: 'ምልክት መወዳእታ ኩሎም ክልከላታት እዩ።',
      },
      points: 20,
      isActive: true,
    },
  ];

  for (const q of imageQuestions) {
    const record = await client.examQuestion.upsert({
      where: { code: q.code },
      update: {
        categoryCode: q.categoryCode,
        topicCategory: q.topicCategory,
        questionText: q.questionText,
        options: q.options,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
        points: q.points,
        isActive: q.isActive,
      },
      create: {
        code: q.code,
        categoryCode: q.categoryCode,
        topicCategory: q.topicCategory,
        questionText: q.questionText,
        options: q.options,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
        points: q.points,
        isActive: q.isActive,
        createdById: authorId,
      },
    });
    console.log(`Seeded question: ${record.code} - ${record.topicCategory}`);
  }
}

export async function seedImageQuestions(client: PrismaClient = prisma) {
  await downloadAndStoreSigns();
  await seedImageQuestionRecords(client);
}

async function main() {
  try {
    await seedImageQuestions(prisma);
    console.log('✅ Successfully downloaded signs and seeded image questions!');
  } catch (err) {
    console.error('❌ Error seeding image questions:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main();
}
