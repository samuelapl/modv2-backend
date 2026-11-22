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

const INTERSECTION_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" width="100%" height="100%">
  <defs>
    <marker id="arrow-blue" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#2563eb" />
    </marker>
    <marker id="arrow-red" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#dc2626" />
    </marker>
    <marker id="arrow-green" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#16a34a" />
    </marker>
  </defs>

  <!-- Grass Terrain Background -->
  <rect width="600" height="450" fill="#3f624d" />

  <!-- Road Cross Intersection Asphalt -->
  <!-- Main Priority Road (North-South) -->
  <rect x="220" y="0" width="160" height="450" fill="#2b2d42" />
  <!-- Secondary Road (East-West) -->
  <rect x="0" y="145" width="600" height="160" fill="#2b2d42" />

  <!-- Road Curbs / Sidewalk Borders -->
  <path d="M 0 145 L 220 145 L 220 0" fill="none" stroke="#8d99ae" stroke-width="4" />
  <path d="M 380 0 L 380 145 L 600 145" fill="none" stroke="#8d99ae" stroke-width="4" />
  <path d="M 0 305 L 220 305 L 220 450" fill="none" stroke="#8d99ae" stroke-width="4" />
  <path d="M 380 450 L 380 305 L 600 305" fill="none" stroke="#8d99ae" stroke-width="4" />

  <!-- Road Center Dashed Lines -->
  <!-- N-S Dashed Yellow Lines -->
  <line x1="300" y1="0" x2="300" y2="135" stroke="#fcd34d" stroke-width="4" stroke-dasharray="14,10" />
  <line x1="300" y1="315" x2="300" y2="450" stroke="#fcd34d" stroke-width="4" stroke-dasharray="14,10" />
  <!-- E-W Dashed White Lines -->
  <line x1="0" y1="225" x2="210" y2="225" stroke="#ffffff" stroke-width="3" stroke-dasharray="12,10" opacity="0.8" />
  <line x1="390" y1="225" x2="600" y2="225" stroke="#ffffff" stroke-width="3" stroke-dasharray="12,10" opacity="0.8" />

  <!-- Stop / Yield Line on Secondary Road (East) -->
  <line x1="380" y1="225" x2="380" y2="305" stroke="#ffffff" stroke-width="8" />

  <!-- Priority Road Diamond Sign on North-South Road -->
  <g transform="translate(185, 380)">
    <polygon points="18,0 36,18 18,36 0,18" fill="#fcd34d" stroke="#ffffff" stroke-width="3" />
    <polygon points="18,5 31,18 18,31 5,18" fill="#f59e0b" />
    <text x="42" y="24" fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="bold">Priority Road</text>
  </g>

  <!-- Yield Sign on Secondary Road -->
  <g transform="translate(400, 320)">
    <polygon points="0,0 24,0 12,24" fill="#ffffff" stroke="#dc2626" stroke-width="4" />
    <text x="30" y="16" fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="bold">Yield Line</text>
  </g>

  <!-- VEHICLE 1: Blue Vehicle on Priority Road (Heading North Straight) -->
  <g transform="translate(245, 330)">
    <rect width="40" height="65" rx="8" fill="#1d4ed8" stroke="#ffffff" stroke-width="2" />
    <!-- Windshield -->
    <rect x="5" y="14" width="30" height="12" rx="2" fill="#93c5fd" />
    <!-- Rear glass -->
    <rect x="6" y="46" width="28" height="8" rx="2" fill="#93c5fd" />
    <!-- Vehicle Number Badge -->
    <circle cx="20" cy="32" r="11" fill="#ffffff" />
    <text x="20" y="37" text-anchor="middle" fill="#1d4ed8" font-family="sans-serif" font-size="14" font-weight="900">1</text>
    <!-- Headlights -->
    <circle cx="6" cy="4" r="3" fill="#fef08a" />
    <circle cx="34" cy="4" r="3" fill="#fef08a" />
  </g>
  <!-- Vehicle 1 Trajectory Arrow -->
  <path d="M 265 320 L 265 80" fill="none" stroke="#2563eb" stroke-width="4" marker-end="url(#arrow-blue)" />

  <!-- VEHICLE 2: Red Vehicle (Southbound, Intending to Turn Left East) -->
  <g transform="translate(315, 60)">
    <rect width="40" height="65" rx="8" fill="#b91c1c" stroke="#ffffff" stroke-width="2" />
    <rect x="5" y="38" width="30" height="12" rx="2" fill="#fca5a5" />
    <rect x="6" y="10" width="28" height="8" rx="2" fill="#fca5a5" />
    <circle cx="20" cy="28" r="11" fill="#ffffff" />
    <text x="20" y="33" text-anchor="middle" fill="#b91c1c" font-family="sans-serif" font-size="14" font-weight="900">2</text>
    <!-- Tail/Headlights -->
    <circle cx="6" cy="60" r="3" fill="#fef08a" />
    <circle cx="34" cy="60" r="3" fill="#fef08a" />
  </g>
  <!-- Vehicle 2 Turning Trajectory Arrow -->
  <path d="M 335 135 L 335 210 Q 335 240 370 245 L 480 245" fill="none" stroke="#dc2626" stroke-width="4" stroke-dasharray="8,6" marker-end="url(#arrow-red)" />

  <!-- VEHICLE 3: Green Vehicle on Secondary Road (Waiting at Yield line) -->
  <g transform="translate(420, 240)">
    <rect width="65" height="42" rx="8" fill="#15803d" stroke="#ffffff" stroke-width="2" />
    <rect x="14" y="5" width="12" height="32" rx="2" fill="#86efac" />
    <rect x="46" y="6" width="8" height="30" rx="2" fill="#86efac" />
    <circle cx="32" cy="21" r="11" fill="#ffffff" />
    <text x="32" y="26" text-anchor="middle" fill="#15803d" font-family="sans-serif" font-size="14" font-weight="900">3</text>
    <circle cx="4" cy="10" r="3" fill="#fef08a" />
    <circle cx="4" cy="32" r="3" fill="#fef08a" />
  </g>
  <!-- Vehicle 3 Trajectory Arrow -->
  <path d="M 410 260 L 260 260" fill="none" stroke="#16a34a" stroke-width="4" stroke-dasharray="8,6" marker-end="url(#arrow-green)" />

  <!-- Info Callout Box -->
  <rect x="15" y="15" width="190" height="90" rx="8" fill="#1e293b" opacity="0.9" stroke="#475569" stroke-width="1.5" />
  <text x="25" y="35" fill="#f8fafc" font-family="sans-serif" font-size="12" font-weight="bold">Intersection Scenario</text>
  <text x="25" y="55" fill="#93c5fd" font-family="sans-serif" font-size="11">Vehicle [1] : Priority Road</text>
  <text x="25" y="73" fill="#fca5a5" font-family="sans-serif" font-size="11">Vehicle [2] : Turning Left</text>
  <text x="25" y="91" fill="#86efac" font-family="sans-serif" font-size="11">Vehicle [3] : Facing Yield</text>
</svg>`;

const PROMPT_SIGNS = [
  {
    name: 'slippery-road.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/e/e9/Zeichen_114_-_Schleudergefahr_bei_N%C3%A4sse_und_Schmutz%2C_StVO_1992.svg',
  },
  {
    name: 'steep-descent.svg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/f/f2/Zeichen_108-56_Gef%C3%A4lle%2C_StVO_1992.svg',
  },
];

async function preparePromptImages() {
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

  // 1. Save and upload the Intersection Priority SVG
  const intersectionPath = path.join(publicSignsDir, 'diagram-intersection-priority.svg');
  fs.writeFileSync(intersectionPath, INTERSECTION_SVG);
  const intersectionBuffer = Buffer.from(INTERSECTION_SVG, 'utf-8');
  await minioClient.putObject(
    BUCKET,
    'road-signs/diagram-intersection-priority.svg',
    intersectionBuffer,
    intersectionBuffer.length,
    { 'Content-Type': 'image/svg+xml' },
  );
  console.log('Uploaded diagram-intersection-priority.svg to MinIO and local public dir');

  // 2. Download and upload Slippery Road & Steep Descent signs
  for (const sign of PROMPT_SIGNS) {
    const localFilePath = path.join(publicSignsDir, sign.name);
    let buffer: Buffer;

    if (fs.existsSync(localFilePath) && fs.statSync(localFilePath).size > 0) {
      console.log(`Using cached sign from disk: ${sign.name}`);
      buffer = fs.readFileSync(localFilePath);
    } else {
      console.log(`Downloading ${sign.name}...`);
      await new Promise((r) => setTimeout(r, 1200));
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

    const objectKey = `road-signs/${sign.name}`;
    await minioClient.putObject(BUCKET, objectKey, buffer, buffer.length, {
      'Content-Type': 'image/svg+xml',
    });
    console.log(`Uploaded ${sign.name} to MinIO (${buffer.length} bytes)`);
  }
}

async function seedPromptImageQuestionsRecords(client: PrismaClient = prisma) {
  console.log('Seeding exam questions with question images and text choices...');

  const trnAdminUser = await client.user.findFirst({ where: { email: 'training.admin@mod.gov.et' } });
  const firstUser = await client.user.findFirst();
  const authorId = trnAdminUser?.id || firstUser?.id;

  if (!authorId) {
    throw new Error('No user found in database to set as author.');
  }

  const promptImageQuestions = [
    {
      code: 'Q-SCENARIO-001',
      categoryCode: 'COMMON',
      topicCategory: 'TRAFFIC_RULES',
      questionImageUrl: 'road-signs/diagram-intersection-priority.svg',
      questionText: {
        en: 'In the intersection scenario illustrated in the diagram above, which vehicle has the legal right-of-way to proceed first?',
        am: 'በሥዕሉ ላይ በሚታየው የመስቀለኛ መንገድ ሁኔታ መሠረት መጀመሪያ የማለፍ ሕጋዊ የቅድሚያ መብት ያለው የትኛው ተሽከርካሪ ነው?',
        om: "Haala daandii qaxxaamuraa fakkicha irratti mul'atu keessatti konkolaataan dursa darbuuf mirga seeraa qabu kami?",
        ti: 'ኣብቲ ስእሊ ዝርአ ዘሎ ናይ መስቀላዊ መንገዲ ኩነታት፡ ቀዳምነት ናይ ምሕላፍ ሕጋዊ መሰል ዘለዎ ኣየናይ መኪና እዩ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'Vehicle 1 (Blue car) — continuing straight on the priority road',
            am: 'ተሽከርካሪ 1 (ሰማያዊ መኪና) — በዋናው የቅድሚያ መንገድ ላይ ቀጥ ብሎ የሚጓዝ',
            om: 'Konkolaataa 1 (Konkolaataa cuquliisa) — daandii dursa qabu irratti qajeeltee kan deemu',
            ti: 'መኪና 1 (ሰማያዊ መኪና) — ኣብቲ ቀዳምነት ዘለዎ ቀንዲ መንገዲ ቀጥታ ዝኸይድ',
          },
        },
        {
          id: 'B',
          text: {
            en: 'Vehicle 2 (Red car) — turning left across oncoming traffic',
            am: 'ተሽከርካሪ 2 (ቀይ መኪና) — ተቃራኒ አቅጣጫን አቋርጦ ወደ ግራ የሚታጠፍ',
            om: 'Konkolaataa 2 (Konkolaataa diimaa) — gara bitaatti kan garagalu',
            ti: 'መኪና 2 (ቀይሕ መኪና) — ንቕድሚት ዝመጽእ መንገዲ ቆሪጹ ናብ ጸጋም ዝጥወ',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Vehicle 3 (Green truck) — waiting behind the yield line on the secondary road',
            am: 'ተሽከርካሪ 3 (አረንጓዴ የጭነት መኪና) — በሁለተኛ ደረጃ መንገድ ላይ የቅድሚያ ስጥ መስመር ይዞ የሚጠብቅ',
            om: 'Konkolaataa 3 (Konkolaataa magariisa) — sarara eeggannoo duuba kan dhaabbate',
            ti: 'መኪና 3 (ቀጠልያ መኪና) — ኣብ ካልኣይ ደረጃ መንገዲ ድሕሪ ናይ ምሕላፍ መስመር ዘሎ',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Whichever vehicle reached the intersection perimeter first',
            am: 'ቀድሞ የመስቀለኛ መንገዱ ወሰን ላይ የደረሰው ተሽከርካሪ',
            om: 'Konkolaataa dura qaxxaamura sana gahe kamiiyyuu',
            ti: 'ቀዲሙ ናብቲ መስቀላዊ መንገዲ ዝበጽሐ መኪና',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Vehicle 1 travels straight on the designated priority road and has primary right-of-way over Vehicle 2 (turning across opposing traffic) and Vehicle 3 (at the yield line).',
        am: 'ተሽከርካሪ 1 የቅድሚያ መብት ባለው ዋና መንገድ ላይ ቀጥ ብሎ ስለሚጓዝ ከሌሎቹ ተሽከርካሪዎች ቀድሞ ያልፋል።',
        om: 'Konkolaataan 1 daandii dursa qabu irra qajeeltee waan deemuuf dursa darba.',
        ti: 'መኪና 1 ኣብቲ ቀዳምነት ዘለዎ ቀንዲ መንገዲ ቀጥታ ስለዝጓዓዝ ቀዲሙ ናይ ምሕላፍ መሰል ኣለዎ።',
      },
      points: 20,
      isActive: true,
    },
    {
      code: 'Q-SIGN-PROMPT-001',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS',
      questionImageUrl: 'road-signs/slippery-road.svg',
      questionText: {
        en: 'What hazard does the road sign shown above warn the driver about?',
        am: 'ከላይ በምስሉ የሚታየው የማስጠንቀቂያ ምልክት ለአሽከርካሪው ምን ዓይነት የመንገድ አደጋን ያሳውቃል?',
        om: "Mallattoon of eeggannoo armaan olitti mul'atu balaa akkamii konkolaachisaa akeekkachiisa?",
        ti: 'ኣብ ላዕሊ ብምስሊ ዝርአ ዘሎ ምልክት ንዘዋሪ እንታይ ዓይነት ሓደጋ መንገዲ የጠንቅቕ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'Slippery road surface ahead; reduce speed, increase following distance, and avoid abrupt braking',
            am: 'ወደፊት የሚያዳልጥ የመንገድ ገጽታ አለ፤ ፍጥነትህን ቀንስ፣ የርቀት ክፍተት ጠብቅ እና ድንገተኛ ፍሬን ከመያዝ ተቆጠብ',
            om: "Daandii mucucaatu fuuldura jira፤ saffisa hir'isi, fageenya eeggadhu, fi tasa firii qabachuu irraa of qusadhu",
            ti: 'ኣብ ቅድሚት ዘንሸራትት መንገዲ ኣሎ፤ ፍጥነትካ ኣጉድል፣ ርሕቐት ሓሉ፣ ድንገታዊ ፍሬን ካብ ምሓዝ ተቖጠብ',
          },
        },
        {
          id: 'B',
          text: {
            en: 'Winding road with dangerous consecutive hairpin curves ahead',
            am: 'ተከታታይ አደገኛ ጠመዝማዛ መንገዶች ወደፊት አሉ',
            om: 'Daandii micciiramaa balaa qabu fuuldura jira',
            ti: 'ተኸታታሊ በላሕቲ ጒብጥታት ዘለዎ መንገዲ ኣብ ቅድሚት ኣሎ',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Loose gravel or stone chippings on the road surface',
            am: 'የተበታተኑ ጠጠሮችና ድንጋዮች በመንገዱ ላይ አሉ',
            om: 'Cirracha daandii irra jiru',
            ti: 'ዝተበታተነ ሑጻን ጸጸርን ኣብቲ መንገዲ ኣሎ',
          },
        },
        {
          id: 'D',
          text: {
            en: 'End of dual carriageway and lane narrowing',
            am: 'ባለ ሁለት አቅጣጫ የተከፈለ መንገድ ማብቂያና የመንገድ መጥበብ',
            om: 'Dhuma daandii guddaa fi daandiin dhiphachuu',
            ti: 'መወዳእታ ናይ ክልተ ኣንፈት መንገዲን ምጽባብን',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'The triangular warning sign illustrates a skidding vehicle, indicating reduced traction from rain, mud, oil, or frost. Drivers must brake gently.',
        am: 'ምልክቱ የሚያዳልጥ መንገድ መኖሩን ያሳያል፤ አሽከርካሪዎች እንዳይንሸራተቱ ፍጥነት መቀነስና ድንገተኛ ፍሬን አለመያዝ አለባቸው።',
        om: "Mallattoon kun daandii mucucaatu agarsiisa፤ saffisa hir'isuun dirqama.",
        ti: 'እዚ ምልክት ዘንሸራትት መንገዲ ከምዘሎ ዘጠንቅቕ እዩ፤ ፍጥነትካ ምጉዳል የድሊ።',
      },
      points: 20,
      isActive: true,
    },
    {
      code: 'Q-SIGN-PROMPT-002',
      categoryCode: 'COMMON',
      topicCategory: 'SAFETY_MECHANICS',
      questionImageUrl: 'road-signs/steep-descent.svg',
      questionText: {
        en: 'When encountering the steep descent road sign shown above, what is the safest driving procedure?',
        am: 'ከላይ የሚታየውን ከፍተኛ ቁልቁለት የሚያሳየውን የመንገድ ምልክት ሲያጋጥምህ ደህንነቱ የተጠበቀው የአነዳድ ዘዴ ምንድን ነው?',
        om: "Mallattoo bu'iinsa ulfaataa armaan olitti mul'atu yoo argitu akkaataan oofuu nageenya qabu maali?",
        ti: 'ኣብ ላዕሊ ዝርአ ዘሎ ናይ ቁልቁለት ምልክት ምስዘጋጥመካ ዝበለጸ ናይ ምዝዋር ሜላ እንታይ እዩ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'Shift into a lower gear to use engine compression braking; avoid resting foot on the brake pedal to prevent brake fade',
            am: 'የፍሬን መዳከምን (Brake Fade) ለመከላከል ዝቅተኛ ማርሽ አስገብተህ በሞተር ፍሬን ተጠቀም፤ እግርህን ያለማቋረጥ ፍሬን ላይ አታሳርፍ',
            om: "Giyaarii gadi aanaatti jijjiiruun humna motoraatiin fayyadami፤ firiin akka hin dadhabneef itti fufiinsaan hin dhiibin",
            ti: 'ፍሬን ከይደክም ናብ ትሑት ማርሽ ኣእቲኻ ብሞተር ፍሬን ተጠቐም፤ ቀጻሊ ፍሬን ኣይትሓዝ',
          },
        },
        {
          id: 'B',
          text: {
            en: 'Shift into neutral (coast out of gear) to reduce engine rpm and save fuel',
            am: 'ነዳጅ ለመቆጠብ ማርሹን አውጥተህ (Neutral) በከፍተኛ ፍጥነት ተንከባለል',
            om: 'Bobaa qusachuuf gara niwutiraaliitti jijjiiri',
            ti: 'ነዳዲ ንምቁጣብ ማርሽ ኣውጺእካ (Neutral) ምዝዋር',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Switch off the engine ignition to descend quietly and cool the radiator',
            am: 'ተሽከርካሪው በጸጥታ እንዲወርድ ሞተሩን አጥፋ',
            om: 'Motora dhaamsi',
            ti: 'ሞተር ኣጥፊእካ ቁልቁል ምውራድ',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Keep highest overdrive gear engaged and pump the handbrake lever continuously',
            am: 'በከፍተኛ ማርሽ እያሽከረከርክ የእጅ ፍሬኑን በተደጋጋሚ ሳብ',
            om: "Giyaarii ol'aanaa qabadhuu firii harkaatiin fayyadami",
            ti: 'ልዑል ማርሽ ሒዝካ ናይ ኢድ ፍሬን ምጥቃም',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Continuous friction braking on steep downhill slopes causes severe brake overheating and total brake fade. Drivers must engage low gear and utilize engine braking.',
        am: 'ቁልቁለት ላይ ፍሬን ያለማቋረጥ መያዝ ፍሬኑ እንዲግልና እንዳይሰራ ያደርጋል። ዝቅተኛ ማርሽ መጠቀም ወሳኝ ነው።',
        om: "Bu'iinsa irratti giyaarii gadi aanaa fayyadamuun dursa qaba.",
        ti: 'ኣብ ቁልቁለት ትሑት ማርሽ ምጥቃም ፍሬን ከይቃጸል ይሕግዝ።',
      },
      points: 20,
      isActive: true,
    },
  ];

  for (const q of promptImageQuestions) {
    const record = await client.examQuestion.upsert({
      where: { code: q.code },
      update: {
        categoryCode: q.categoryCode,
        topicCategory: q.topicCategory,
        questionImageUrl: q.questionImageUrl,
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
        questionImageUrl: q.questionImageUrl,
        questionText: q.questionText,
        options: q.options,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
        points: q.points,
        isActive: q.isActive,
        createdById: authorId,
      },
    });
    console.log(`Seeded prompt image question: ${record.code} (${record.questionImageUrl})`);
  }
}

export async function seedPromptImageQuestions(client: PrismaClient = prisma) {
  await preparePromptImages();
  await seedPromptImageQuestionsRecords(client);
}

async function main() {
  try {
    await seedPromptImageQuestions(prisma);
    console.log('✅ Successfully seeded questions with image prompts and text choices!');
  } catch (err) {
    console.error('❌ Error seeding prompt image questions:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main();
}
