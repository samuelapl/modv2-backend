import { PrismaClient, SystemRole, PersonnelStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { SEED_PASSWORD } from './seed-password';
import { autoVerifiedIdentity } from '../src/modules/personnel/helpers/identity-verification.helper';
import { Permission } from '../src/common/enums/permissions.enum';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Starting MoD IDLMS Database Seed ---');

  // -------------------------------------------------------------------------
  // 1. Seed All 12 Official MoD Role Templates & Granular Permissions
  //    (Directly aligned with Section 6 of the MoD Requirements Document)
  // -------------------------------------------------------------------------
  const roleTemplates: {
    role: SystemRole;
    displayName: string;
    description: string;
    permissions: Permission[];
  }[] = [
    {
      role: SystemRole.SYSTEM_ADMIN,
      displayName: 'System Administrator',
      description:
        'Super administrator: holds every permission in the system, including technical configuration, accounts, role templates and reference data.',
      // Every permission in the catalog, so new permissions are picked up on the next seed.
      // Separation of duties: an administrator cannot certify medical fitness.
      permissions: Object.values(Permission).filter(
        (p) => p !== Permission.MEDICAL_RECORD_FIT,
      ),
    },
    {
      role: SystemRole.CENTRAL_LICENSING_ADMIN,
      displayName: 'Central Licensing Administrator',
      description:
        'Manage central records, verify national licences, screen applications, and coordinate approvals.',
      permissions: [
        Permission.DRIVERS_VIEW_ALL,
        Permission.DRIVERS_REGISTER,
        Permission.DRIVERS_UPDATE,
        Permission.NATIONAL_DL_SUBMIT,
        Permission.NATIONAL_DL_VERIFY,
        Permission.CATEGORIES_READ,
        Permission.APPLICATIONS_CREATE,
        Permission.APPLICATIONS_VIEW_ALL,
        Permission.APPLICATIONS_SCREEN,
        Permission.MEDICAL_VIEW_OUTCOME,
        Permission.CREDENTIALS_VERIFY_QR,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
        Permission.REPORTS_VIEW,
      ],
    },
    {
      role: SystemRole.UNIT_COORDINATOR,
      displayName: 'Unit / Department Coordinator',
      description:
        'Register unit drivers, submit applications, validate administrative details, and track unit cases.',
      permissions: [
        Permission.DRIVERS_VIEW_OWN,
        Permission.DRIVERS_VIEW_UNIT,
        Permission.DRIVERS_REGISTER,
        Permission.NATIONAL_DL_SUBMIT,
        Permission.CATEGORIES_READ,
        Permission.APPLICATIONS_CREATE,
        Permission.APPLICATIONS_VIEW_OWN,
        Permission.MEDICAL_VIEW_OUTCOME,
        Permission.SAFETY_REPORT_INCIDENT,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
    {
      role: SystemRole.TRAINING_ADMIN,
      displayName: 'Training Administrator',
      description:
        'Manage approved driver training courses, instructors, class sessions, and completion records.',
      permissions: [
        Permission.CATEGORIES_READ,
        Permission.TRAINING_MANAGE_COURSES,
        Permission.TRAINING_LOG_ATTENDANCE,
        Permission.EXAMS_MANAGE_BANK,
        Permission.APPLICATIONS_VIEW_ALL,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
        Permission.REPORTS_VIEW,
      ],
    },
    {
      role: SystemRole.INSTRUCTOR,
      displayName: 'Instructor',
      description:
        'Record training participation, attendance hours, and practical competency observations.',
      permissions: [
        Permission.CATEGORIES_READ,
        Permission.TRAINING_LOG_ATTENDANCE,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
    {
      role: SystemRole.EXAMINER,
      displayName: 'Examiner',
      description:
        'Schedule and conduct theoretical and practical assessments and enter locked scores.',
      permissions: [
        Permission.CATEGORIES_READ,
        Permission.EXAMS_MANAGE_SCHEDULES,
        Permission.EXAMS_GRADE_LOCKED,
        Permission.EXAMS_MANAGE_BANK,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
    {
      role: SystemRole.MEDICAL_REVIEWER,
      displayName: 'Medical Reviewer',
      description:
        'Record fitness-to-drive outcome, review date, and operational driving restrictions.',
      permissions: [
        Permission.MEDICAL_RECORD_FIT,
        Permission.MEDICAL_VIEW_OUTCOME,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
    {
      role: SystemRole.APPROVING_AUTHORITY,
      displayName: 'Approving Authority',
      description:
        'Review eligibility and approve, reject, suspend, or reinstate within delegated command authority.',
      permissions: [
        Permission.DRIVERS_VIEW_ALL,
        Permission.CATEGORIES_READ,
        Permission.APPLICATIONS_VIEW_ALL,
        Permission.APPLICATIONS_APPROVE,
        Permission.MEDICAL_VIEW_OUTCOME,
        Permission.CREDENTIALS_VERIFY_QR,
        Permission.CREDENTIALS_REPRINT_OVERRIDE,
        Permission.SAFETY_INVESTIGATE,
        Permission.SAFETY_SUSPEND,
        Permission.SAFETY_REINSTATE,
        Permission.STORAGE_DOWNLOAD,
        Permission.REPORTS_VIEW,
      ],
    },
    {
      role: SystemRole.CREDENTIAL_ISSUER,
      displayName: 'Credential Issuer',
      description:
        'Generate, print, activate, replace, and manage approved MoD driving credentials.',
      permissions: [
        Permission.DRIVERS_VIEW_ALL,
        Permission.CATEGORIES_READ,
        Permission.APPLICATIONS_VIEW_ALL,
        Permission.CREDENTIALS_ISSUE,
        Permission.CREDENTIALS_PRINT,
        Permission.CREDENTIALS_VERIFY_QR,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
    {
      role: SystemRole.VERIFICATION_OFFICER,
      displayName: 'Verification Officer',
      description:
        'Verify credential authenticity via QR and perform real-time vehicle dispatch eligibility checks.',
      permissions: [
        Permission.CREDENTIALS_VERIFY_QR,
        Permission.ELIGIBILITY_CHECK,
      ],
    },
    {
      role: SystemRole.AUDITOR,
      displayName: 'Auditor / Compliance Officer',
      description:
        'Read-only inspection of tamper-evident audit logs, decisions, exceptions, and compliance reports.',
      permissions: [
        Permission.DRIVERS_VIEW_ALL,
        Permission.APPLICATIONS_VIEW_ALL,
        Permission.AUDIT_VIEW_LOGS,
        Permission.AUDIT_EXPORT,
        Permission.REPORTS_VIEW,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
    {
      role: SystemRole.STAFF_DRIVER,
      displayName: 'Ministry Staff Member / Applicant',
      description:
        'Submit own applications, view application status, check training schedules, and access digital QR permit.',
      permissions: [
        Permission.DRIVERS_VIEW_OWN,
        Permission.CATEGORIES_READ,
        Permission.NATIONAL_DL_SUBMIT,
        Permission.APPLICATIONS_CREATE,
        Permission.APPLICATIONS_VIEW_OWN,
        Permission.TRAINING_VIEW_OWN,
        Permission.CREDENTIALS_VIEW_OWN,
        Permission.STORAGE_UPLOAD,
        Permission.STORAGE_DOWNLOAD,
      ],
    },
  ];

  for (const rt of roleTemplates) {
    await prisma.rolePermission.upsert({
      where: { role: rt.role },
      update: {
        displayName: rt.displayName,
        description: rt.description,
        permissions: rt.permissions,
      },
      create: {
        role: rt.role,
        displayName: rt.displayName,
        description: rt.description,
        permissions: rt.permissions,
      },
    });
  }
  console.log(`Seeded ${roleTemplates.length} RolePermission templates.`);

  // -------------------------------------------------------------------------
  // 2. Core Organizational Units
  // -------------------------------------------------------------------------
  const logUnit = await prisma.organizationalUnit.upsert({
    where: { code: 'LOG-CORPS' },
    update: {},
    create: {
      code: 'LOG-CORPS',
      name: 'Main Logistics & Transport Directorate',
    },
  });

  const baseUnit = await prisma.organizationalUnit.upsert({
    where: { code: 'CENTRAL-BASE-01' },
    update: {},
    create: {
      code: 'CENTRAL-BASE-01',
      name: 'Central Military Base Transport Division',
      parentUnitId: logUnit.id,
    },
  });

  const additionalUnits = [
    { code: 'ENG-CORPS', name: 'Engineering & Construction Directorate' },
    { code: 'AIR-TRANS', name: 'Air Force Ground Transport Wing' },
    { code: 'MED-CORPS', name: 'Military Health & Ambulance Directorate' },
    { code: 'HQ-ADMIN', name: 'Ministry Headquarters Support Pool' },
  ];

  for (const unit of additionalUnits) {
    await prisma.organizationalUnit.upsert({
      where: { code: unit.code },
      update: { name: unit.name },
      create: {
        code: unit.code,
        name: unit.name,
      },
    });
  }

  console.log(
    'Seeded Organizational Units:',
    logUnit.code,
    baseUnit.code,
    additionalUnits.map((u) => u.code).join(', '),
  );

  // -------------------------------------------------------------------------
  // 3. Standard MoD Vehicle Categories
  // -------------------------------------------------------------------------
  const categories = [
    {
      code: 'CAT-LV',
      name: 'Light Passenger & Utility Vehicle',
      description: 'Sedans, 4WD patrols, light utility transports up to 3,500 kg',
      minAge: 18,
      validity: 3,
      requiresNatLicense: false,
      requiresMedical: true,
    },
    {
      code: 'CAT-MV',
      name: 'Medium Cargo & Transport Vehicle',
      description: 'Medium transport trucks, supply carriers up to 7,500 kg',
      minAge: 20,
      validity: 3,
      requiresNatLicense: false,
      requiresMedical: true,
    },
    {
      code: 'CAT-HV',
      name: 'Heavy Freight & Logistics Vehicle',
      description: 'Heavy duty tactical cargo, fuel tankers, heavy haulers over 7,500 kg',
      minAge: 22,
      validity: 3,
      requiresNatLicense: false,
      requiresMedical: true,
    },
    {
      code: 'CAT-PT',
      name: 'Troop & Passenger Transport Bus',
      description: 'Personnel carriers and military buses carrying more than 16 passengers',
      minAge: 23,
      validity: 3,
      requiresNatLicense: false,
      requiresMedical: true,
    },
    {
      code: 'CAT-SP',
      name: 'Special Purpose & Base Equipment',
      description: 'Recovery vehicles, forklifts, airfield tugs, tracked compound machinery',
      minAge: 21,
      validity: 2,
      requiresNatLicense: false, // Internal base compound equipment
      requiresMedical: true,
    },
  ];

  for (const cat of categories) {
    await prisma.vehicleCategory.upsert({
      where: { code: cat.code },
      update: {
        name: cat.name,
        description: cat.description,
        minAgeRequired: cat.minAge,
        validityYears: cat.validity,
        requiresNationalLicense: cat.requiresNatLicense,
        requiresMedical: cat.requiresMedical,
      },
      create: {
        code: cat.code,
        name: cat.name,
        description: cat.description,
        minAgeRequired: cat.minAge,
        validityYears: cat.validity,
        requiresNationalLicense: cat.requiresNatLicense,
        requiresMedical: cat.requiresMedical,
      },
    });
  }
  console.log(`Seeded ${categories.length} Vehicle Categories.`);

  // -------------------------------------------------------------------------
  // 3b. Standard MoD Driver Training Courses (Form 4 Baseline)
  // -------------------------------------------------------------------------
  const baselineCourses = [
    {
      courseCode: 'TRN-LV-01',
      title: 'Defensive Light Utility & Patrol Driving',
      categoryCodes: ['CAT-LV'],
      durationHours: 24,
      syllabus: 'Convoy discipline, light 4WD defensive handling, night blackout driving.',
    },
    {
      courseCode: 'TRN-MV-01',
      title: 'Medium Logistics Convoy Operations',
      categoryCodes: ['CAT-MV'],
      durationHours: 32,
      syllabus: 'Medium truck load securing, off-road gradient recovery, convoy spacing.',
    },
    {
      courseCode: 'TRN-HV-01',
      title: 'Heavy Freight & Articulated Vehicle Course',
      categoryCodes: ['CAT-HV'],
      durationHours: 40,
      syllabus: 'Heavy cargo haulage, air-brake systems, mountain pass convoy control.',
    },
    {
      courseCode: 'TRN-PT-01',
      title: 'Troop & Passenger Bus Safety Operations',
      categoryCodes: ['CAT-PT'],
      durationHours: 36,
      syllabus: 'Passenger safety evacuation drills, long-distance troop transport checks.',
    },
    {
      courseCode: 'TRN-SP-01',
      title: 'Base Equipment & Recovery Machinery',
      categoryCodes: ['CAT-SP'],
      durationHours: 24,
      syllabus: 'Compound safety rules, crane/recovery winch operation, forklift maneuvers.',
    },
  ];

  for (const course of baselineCourses) {
    await prisma.trainingCourse.upsert({
      where: { courseCode: course.courseCode },
      update: {
        title: course.title,
        categoryCodes: course.categoryCodes,
        durationHours: course.durationHours,
        syllabus: course.syllabus,
      },
      create: course,
    });
  }
  console.log(`Seeded ${baselineCourses.length} MoD Training Courses.`);

  // -------------------------------------------------------------------------
  // 4. Seed Test Accounts for ALL 12 Official MoD Roles
  // -------------------------------------------------------------------------
  const defaultPassword = await bcrypt.hash(SEED_PASSWORD, 10);

  const testAccounts = [
    {
      serviceNumber: 'MOD-ADMIN-001',
      firstName: 'Tewodros',
      middleName: 'Alemu',
      lastName: 'Gebremedhin',
      fullName: 'Tewodros Alemu Gebremedhin',
      rank: 'Colonel',
      phone: '+251911100001',
      email: 'sysadmin@mod.gov.et',
      role: SystemRole.SYSTEM_ADMIN,
    },
    {
      serviceNumber: 'MOD-LIC-001',
      firstName: 'Mekdes',
      middleName: 'Tadesse',
      lastName: 'Wolde',
      fullName: 'Mekdes Tadesse Wolde',
      rank: 'Major',
      phone: '+251911100002',
      email: 'licensing@mod.gov.et',
      role: SystemRole.CENTRAL_LICENSING_ADMIN,
    },
    {
      serviceNumber: 'MOD-COORD-001',
      firstName: 'Solomon',
      middleName: 'Bekele',
      lastName: 'Abate',
      fullName: 'Solomon Bekele Abate',
      rank: 'Captain',
      phone: '+251911100003',
      email: 'coordinator@mod.gov.et',
      role: SystemRole.UNIT_COORDINATOR,
    },
    {
      serviceNumber: 'MOD-TRN-001',
      firstName: 'Bereket',
      middleName: 'Haile',
      lastName: 'Mulugeta',
      fullName: 'Bereket Haile Mulugeta',
      rank: 'Major',
      phone: '+251911100004',
      email: 'training.admin@mod.gov.et',
      role: SystemRole.TRAINING_ADMIN,
    },
    {
      serviceNumber: 'MOD-INST-001',
      firstName: 'Girma',
      middleName: 'Kebede',
      lastName: 'Negash',
      fullName: 'Girma Kebede Negash',
      rank: 'Sergeant',
      phone: '+251911100005',
      email: 'instructor@mod.gov.et',
      role: SystemRole.INSTRUCTOR,
    },
    {
      serviceNumber: 'MOD-EXAM-001',
      firstName: 'Hana',
      middleName: 'Tesfaye',
      lastName: 'Gizaw',
      fullName: 'Hana Tesfaye Gizaw',
      rank: 'Captain',
      phone: '+251911100006',
      email: 'examiner@mod.gov.et',
      role: SystemRole.EXAMINER,
    },
    {
      serviceNumber: 'MOD-MED-001',
      firstName: 'Selamawit',
      middleName: 'Assefa',
      lastName: 'Tsegaye',
      fullName: 'Selamawit Assefa Tsegaye',
      rank: 'Major (MD)',
      phone: '+251911100007',
      email: 'medical@mod.gov.et',
      role: SystemRole.MEDICAL_REVIEWER,
    },
    {
      serviceNumber: 'MOD-CMDR-001',
      firstName: 'Abebe',
      middleName: 'Worku',
      lastName: 'Demissie',
      fullName: 'Abebe Worku Demissie',
      rank: 'Brigadier General',
      phone: '+251911100008',
      email: 'commander@mod.gov.et',
      role: SystemRole.APPROVING_AUTHORITY,
    },
    {
      serviceNumber: 'MOD-ISSUER-001',
      firstName: 'Kidist',
      middleName: 'Mengistu',
      lastName: 'Zewdie',
      fullName: 'Kidist Mengistu Zewdie',
      rank: 'Lieutenant',
      phone: '+251911100009',
      email: 'issuer@mod.gov.et',
      role: SystemRole.CREDENTIAL_ISSUER,
    },
    {
      serviceNumber: 'MOD-GUARD-001',
      firstName: 'Yonas',
      middleName: 'Desta',
      lastName: 'Berhe',
      fullName: 'Yonas Desta Berhe',
      rank: 'Corporal',
      phone: '+251911100010',
      email: 'checkpoint@mod.gov.et',
      role: SystemRole.VERIFICATION_OFFICER,
    },
    {
      serviceNumber: 'MOD-AUDIT-001',
      firstName: 'Rahel',
      middleName: 'Lemma',
      lastName: 'Fikre',
      fullName: 'Rahel Lemma Fikre',
      rank: 'Lieutenant Colonel',
      phone: '+251911100011',
      email: 'auditor@mod.gov.et',
      role: SystemRole.AUDITOR,
    },
  ];

  for (const acc of testAccounts) {
    await prisma.user.upsert({
      where: { serviceNumber: acc.serviceNumber },
      update: {
        fullName: acc.fullName,
        firstName: acc.firstName,
        middleName: acc.middleName,
        lastName: acc.lastName,
        rank: acc.rank,
        phone: acc.phone,
        roles: [acc.role],
        passwordHash: defaultPassword,
        isActive: true,
      },
      create: {
        serviceNumber: acc.serviceNumber,
        fullName: acc.fullName,
        firstName: acc.firstName,
        middleName: acc.middleName,
        lastName: acc.lastName,
        rank: acc.rank,
        phone: acc.phone,
        email: acc.email,
        passwordHash: defaultPassword,
        roles: [acc.role],
        unitId: logUnit.id,
        isActive: true,
      },
    });
  }

  // Staff Driver with full DriverProfile
  await prisma.user.upsert({
    where: { serviceNumber: 'MOD-88219' },
    update: {
      firstName: 'Dawit',
      middleName: 'Tesfaye',
      lastName: 'Bogale',
      fullName: 'Dawit Tesfaye Bogale',
      rank: 'Corporal',
      phone: '+251911223344',
      roles: [SystemRole.STAFF_DRIVER],
      passwordHash: defaultPassword,
      isActive: true,
      driverProfile: {
        update: {
          firstName: 'Dawit',
          middleName: 'Tesfaye',
          lastName: 'Bogale',
          fullName: 'Dawit Tesfaye Bogale',
          fullNameAm: 'ዳዊት ተስፋዬ ቦጋለ',
          ...autoVerifiedIdentity(),
        },
      },
    },
    create: {
      serviceNumber: 'MOD-88219',
      firstName: 'Dawit',
      middleName: 'Tesfaye',
      lastName: 'Bogale',
      fullName: 'Dawit Tesfaye Bogale',
      rank: 'Corporal',
      phone: '+251911223344',
      email: 'dawit.tesfaye@mod.gov.et',
      passwordHash: defaultPassword,
      roles: [SystemRole.STAFF_DRIVER],
      unitId: logUnit.id,
      isActive: true,
      driverProfile: {
        create: {
          serviceNumber: 'MOD-88219',
          firstName: 'Dawit',
          middleName: 'Tesfaye',
          lastName: 'Bogale',
          fullName: 'Dawit Tesfaye Bogale',
          fullNameAm: 'ዳዊት ተስፋዬ ቦጋለ',
          rank: 'Corporal',
          gender: 'MALE',
          nationalIdNumber: 'FAN-882190001',
          dateOfBirth: new Date('1998-05-12'),
          bloodGroup: 'O+',
          contactPhone: '+251911223344',
          emergencyContactName: 'Tigist Tesfaye',
          emergencyContactPhone: '+251911223399',
          unitId: logUnit.id,
          personnelStatus: PersonnelStatus.ACTIVE,
          // Dev convenience: the demo driver can apply straight away (no photo to upload).
          profileStatus: 'COMPLETE',
          profileCompletedAt: new Date(),
          ...autoVerifiedIdentity(),
        },
      },
    },
  });

  console.log(`Seeded all 12 test user accounts (Default password: ${SEED_PASSWORD})`);

  // -------------------------------------------------------------------------
  // 4b. Seed Baseline Theoretical Exam Question Bank (4-Language Parity)
  // -------------------------------------------------------------------------
  const trnAdminUser = await prisma.user.findFirst({ where: { email: 'training.admin@mod.gov.et' } });
  const authorId = trnAdminUser?.id || (await prisma.user.findFirst())!.id;

  const baselineQuestions = [
    {
      code: 'Q-SIGNS-001',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS' as any,
      questionText: {
        en: 'What is the mandatory action when approaching an octagonal red STOP sign?',
        am: 'ባለ ስምንት ማዕዘን ቀይ የቁም (STOP) ምልክት ሲያጋጥምህ ምን ማድረግ ግዴታ ነው?',
        om: 'Mallattoo Dhaabi (STOP) boca saddeetii diimaa yeroo argitu maaltu dirqama ta’a?',
        ti: 'ባዓል 8 ኩርናዕ ቀይሕ ምልክት ደውበል (STOP) እንትገጥመካ እንታይ ምግባር ግቡእ እዩ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'Slow down and proceed if no vehicles are visible',
            am: 'ፍጥነት በመቀነስ ተሽከርካሪ ከሌለ በቀጥታ ማለፍ',
            om: 'Saffisa hir’isuun yoo konkolaataan hin jirre darbuu',
            ti: 'ፍጥነት ብምንካይ መኪና እንተዘየላ ምሕላፍ',
          },
        },
        {
          id: 'B',
          text: {
            en: 'Come to a complete stop at the stop line before proceeding',
            am: 'ከማለፍህ በፊት በማቆሚያው መስመር ላይ ሙሉ በሙሉ መቆም',
            om: 'Osoo hin darbin dura sarara dhaabbachuu irratti guutummaatti dhaabbachuu',
            ti: 'ቅድሚ ምሕላፍካ ኣብቲ መስመር ምቁራጽ ምሉእ ብምሉእ ደው ምባል',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Sound the horn and continue at the same speed',
            am: 'ክላክስ በማሰማት በተመሳሳይ ፍጥነት መቀጠል',
            om: 'Turunbaa dhageessisuun saffisa walfakkaataan itti fufuu',
            ti: 'ክላክስ ብምስማዕ ብተመሳሳሊ ፍጥነት ምቕጻል',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Stop only if pedestrians are crossing',
            am: 'እግረኞች መንገድ እያቋረጡ ከሆነ ብቻ መቆም',
            om: 'Yoo namoonni daandii qaxxaamuraa jiran qofa dhaabbachuu',
            ti: 'እግረኛታት መንገዲ ይሳገሩ እንተሃልዮም ጥራሕ ደው ምባል',
          },
        },
      ],
      correctOptionId: 'B',
      explanation: {
        en: 'An octagonal STOP sign mandates a full halt behind the line before yielding and proceeding.',
        am: 'ባለ ስምንት ማዕዘን የቁም ምልክት ቅድሚያ ከመስጠትህ በፊት ሙሉ በሙሉ እንድትቆም ያስገድዳል።',
        om: 'Mallattoon STOP dura guutummaatti dhaabbachuu dirqisiisa.',
        ti: 'ምልክት STOP ምሉእ ብምሉእ ደው ምባል የገድድ።',
      },
    },
    {
      code: 'Q-SIGNS-002',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS' as any,
      questionText: {
        en: 'What does a triangular warning sign with red border and exclamation mark mean?',
        am: 'ቀይ ጠርዝና የቃለ-አጋኖ ምልክት ያለው ባለ ሶስት ማዕዘን ምልክት ምን ያሳያል?',
        om: 'Mallattoon roog-sadee sarara diimaa fi mallattoo dinqisifannaa qabu maal agarsiisa?',
        ti: 'ቀይሕ ወሰን ዘለዎ ባለ 3 ኩርናዕ ምልክት እንታይ የረድእ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'General hazard / danger ahead, proceed with heightened caution',
            am: 'አጠቃላይ አደጋ ከፊት አለ፤ በከፍተኛ ጥንቃቄ አሽከርክር',
            om: 'Balaan fuuldura jira፤ of eeggannoo guddaadhaan oofi',
            ti: 'ሓፈሻዊ ሓደጋ ኣሎ፤ ብልዑል ጥንቃቐ ምዝዋር',
          },
        },
        {
          id: 'B',
          text: {
            en: 'End of all speed restrictions',
            am: 'የፍጥነት ገደብ ማብቂያ',
            om: 'Dhuma daangaa saffisaa',
            ti: 'መወዳእታ ናይ ፍጥነት ደረት',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Hospital or first aid station ahead',
            am: 'ሆስፒታል ወይም የመጀመሪያ እርዳታ ጣቢያ',
            om: 'Hospitaala ykn buufata yaalaa',
            ti: 'ሆስፒታል ወይ መበገሲ ሓገዝ',
          },
        },
        {
          id: 'D',
          text: {
            en: 'One-way military corridor',
            am: 'የአንድ አቅጣጫ ወታደራዊ መንገድ',
            om: 'Daandii kallattii tokkoo loltummaa',
            ti: 'ናይ ሓደ ኣንፈት ወተሃደራዊ መንገዲ',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'A triangular sign with an exclamation point denotes unspecified general danger ahead requiring reduced speed.',
        am: 'የቃለ አጋኖ ምልክት ያለው ባለ ሦስት ማዕዘን ምልክት ወደፊት አደጋ መኖሩንና ፍጥነት መቀነስ እንዳለብህ ያሳያል።',
        om: 'Balaa fuuldura jiru agarsiisa.',
        ti: 'ሓደጋ ከምዘሎ ዘመልክት እዩ።',
      },
    },
    {
      code: 'Q-RULES-001',
      categoryCode: 'COMMON',
      topicCategory: 'TRAFFIC_RULES' as any,
      questionText: {
        en: 'At an uncontrolled roundabout, who has the primary right-of-way?',
        am: 'ምንም ዓይነት ምልክት በሌለው ክብ አደባባይ (Roundabout) ቅድሚያ የማን ነው?',
        om: 'Rundabawutii mallattoo hin qabne irratti dursi kan eenyuuti?',
        ti: 'ምልክት ኣብ ዘይብሉ ዓቢ አደባባይ (Roundabout) ቀዳምነት ናይ መን እዩ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'Vehicles already circulating inside the roundabout from the left',
            am: 'ቀድመው በክብ አደባባዩ ውስጥ እየተዘዋወሩ ያሉ ተሽከርካሪዎች',
            om: 'Konkolaattota duraan naannoo sana keessa naanna’aa jiran',
            ti: 'ቅድም ኢለን ኣብቲ አደባባይ ዝዞራ ዘለዋ መካይን',
          },
        },
        {
          id: 'B',
          text: {
            en: 'Vehicles entering the roundabout at highest speed',
            am: 'በከፍተኛ ፍጥነት ወደ አደባባዩ የሚገቡ ተሽከርካሪዎች',
            om: 'Konkolaattota saffisa guddaan galan',
            ti: 'ብልዑል ፍጥነት ናብቲ አደባባይ ዝአትዋ',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Heavier vehicles regardless of location',
            am: 'የመጫን አቅማቸው ትላልቅ የሆኑ ተሽከርካሪዎች',
            om: 'Konkolaattota gurguddoo',
            ti: 'ዝኸበዳ መካይን',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Vehicles exiting to the right lane',
            am: 'ወደ ቀኝ መስመር የሚወጡ ተሽከርካሪዎች',
            om: 'Konkolaattota gara mirgaatti bahan',
            ti: 'ናብ የማን ዝወጻ መካይን',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Vehicles already circulating in the roundabout possess legal right-of-way over vehicles entering.',
        am: 'አደባባዩ ውስጥ ያሉ ተሽከርካሪዎች ወደ አደባባዩ ከሚገቡት የመቅደም መብት አላቸው።',
        om: 'Warri keessa jiran dursa qabu.',
        ti: 'እተን ውሽጢ ዘለዋ ቀዳምነት ኣለወን።',
      },
    },
    {
      code: 'Q-MECH-001',
      categoryCode: 'COMMON',
      topicCategory: 'SAFETY_MECHANICS' as any,
      questionText: {
        en: 'What is the standard procedure when the engine temperature warning light turns RED while driving?',
        am: 'እያሽከረከሩ እያሉ የሞተር ሙቀት ማሳወቂያ መብራት ቀይ ሆኖ ቢበራ ትክክለኛው እርምጃ ምንድን ነው?',
        om: 'Osoo ooftuu ifaan teempireechara motoraa DIIMAA yoo ta’e tarkaanfiin sirriin maali?',
        ti: 'እናዘወርካ እንተለኻ ናይ ሞተር ሙቐት መብራህቲ ቀይሕ እንተወሊዑ እንታይ ክግበር ኣለዎ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'Safely pull over immediately, turn off the engine, and allow it to cool before checking coolant',
            am: 'ወዲያውኑ በጥንቃቄ መንገድ ይዘህ አቁም፤ ሞተሩን አጥፋ፤ ከመመርመርህ በፊት እንዲቀዘቅዝ አድርግ',
            om: 'Baqqaana qabachuun dhaabi፤ motora dhaamsi፤ osoo hin sakatta’in dura akka qabbanaa’u godhi',
            ti: 'ብጥንቃቐ ደው ኣብል፤ ሞተር ኣጥፍእ፤ ቅድሚ ምምርማርካ ክሳብ ዝዝሕል ተጸበ',
          },
        },
        {
          id: 'B',
          text: {
            en: 'Immediately open the radiator cap while the engine is hot to vent pressure',
            am: 'ሞተሩ ትኩስ እያለ ጫናውን ለማስወጣት ወዲያውኑ የራዲያተሩን ክዳን መክፈት',
            om: 'Qadaada raadiyeetaraa battalumatti banuu',
            ti: 'ሞተር እናረሰነ እንከሎ ቀጥታ ናይ ራድያተር ክዳን ምኽፋት',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Accelerate rapidly to increase air flow through the radiator',
            am: 'አየር ወደ ራዲያተሩ እንዲገባ ፍጥነትን በከፍተኛ ሁኔታ መጨመር',
            om: 'Qilleensi akka galu saffisa dabaluu',
            ti: 'ንፋስ ንምእታው ፍጥነት ምውሳኽ',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Ignore the light until reaching the destination base',
            am: 'የመድረሻ ካምፕ እስክትደርስ ድረስ መብራቱን ችላ ማለት',
            om: 'Hanga buufata geessutti ificha dhiisuu',
            ti: 'ናብቲ ካምፕ ክሳብ ትበጽሕ ዕሽሽ ምባል',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Never open a hot radiator cap (severe burn risk). Stop safely, shut down, and inspect after cooling.',
        am: 'ሞተር ትኩስ እያለ ራዲያተር መክፈት ከባድ ቃጠሎ ያስከትላል። መኪናውን አቁመህ አጥፋ።',
        om: 'Osoo ho’aa jiruu raadiyeetara hin banin.',
        ti: 'እናረሰነ እንከሎ ራድያተር ኣይትክፈት።',
      },
    },
    {
      code: 'Q-MIL-001',
      categoryCode: 'COMMON',
      topicCategory: 'MILITARY_REGULATIONS' as any,
      questionText: {
        en: 'In a military vehicle convoy, what is the standard minimum safety following distance on open highway?',
        am: 'በወታደራዊ ኮንቮይ ጉዞ ወቅት ክፍት አውራ ጎዳና ላይ በተሽከርካሪዎች መካከል ሊጠበቅ የሚገባው አነስተኛ ርቀት ስንት ነው?',
        om: 'Imala konvoyii waraanaa keessatti daandii guddaa irratti fageenyi xiqqaan eegamu qabu meeqa?',
        ti: 'ኣብ ወተሃደራዊ ኮንቮይ ኣብ ክፉት ጐደና ኣብ መንጎ መካይን ክህልዎ ዝግባእ ዝተሓተ ርሕቐት ክንደይ እዩ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: '50 to 100 meters, adjusting for speed and convoy commander orders',
            am: 'ከ 50 እስከ 100 ሜትር፤ እንደ ፍጥነቱና የኮንቮይ አዛዥ ትዕዛዝ የሚስተካከል',
            om: 'Meetira 50 hanga 100, saffisaa fi ajaja ajajaa irratti hundaa’uun',
            ti: 'ካብ 50 ክሳብ 100 ሜትሮ፤ ከም ፍጥነትን ትእዛዝ ኣዛዝን ዝውሰን',
          },
        },
        {
          id: 'B',
          text: {
            en: '5 meters to prevent civilian vehicles from cutting in',
            am: 'የሲቪል ተሽከርካሪዎች መሀል እንዳይገቡ 5 ሜትር ብቻ',
            om: 'Meetira 5 qofa',
            ti: '5 ሜትሮ ጥራሕ',
          },
        },
        {
          id: 'C',
          text: {
            en: '250 meters regardless of terrain',
            am: 'በማንኛውም የመንገድ ሁኔታ 250 ሜትር',
            om: 'Meetira 250',
            ti: '250 ሜትሮ ኣብ ኩሉ ኩነታት',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Bumper-to-bumper at all times',
            am: 'የፊትና የኋላ መከላከያ (Bumper) እስኪነካካ ድረስ ተጠግቶ መጓዝ',
            om: 'Walitti qabamuun oofuu',
            ti: 'ተጣቢቕካ ምኻድ',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'MoD convoy directives enforce 50-100m inter-vehicle spacing to prevent accordion collisions and afford ambush dispersion.',
        am: 'የመከላከያ ኮንቮይ መመሪያ የሰንሰለት ግጭትን ለመከላከል ከ50-100 ሜትር ርቀት እንዲጠበቅ ያዛል።',
        om: 'Fageenya meetira 50-100 eeguun dirqama.',
        ti: 'ናይ 50-100 ሜትሮ ርሕቐት ምሕላው ግቡእ እዩ።',
      },
    },
    {
      code: 'Q-HV-001',
      categoryCode: 'CAT-HV',
      topicCategory: 'SAFETY_MECHANICS' as any,
      questionText: {
        en: 'For heavy commercial/military trucks with pneumatic air brakes, what is the minimum safe operating air pressure?',
        am: 'የአየር ፍሬን (Air Brake) ላላቸው ከባድ ወታደራዊ ተሽከርካሪዎች ደህንነቱ የተጠበቀ አነስተኛ የአየር ግፊት ስንት ነው?',
        om: 'Konkolaattota gurguddoo qilleensaan hojjetaniif dhiibbaan qilleensaa xiqqaan maali?',
        ti: 'ናይ ንፋስ ፍሬን ንዘለወን ከበድቲ መካይን ዝተሓተ ድሕነት ዘለዎ ጸቕጢ ንፋስ ክንደይ እዩ?',
      },
      options: [
        {
          id: 'A',
          text: {
            en: 'At least 60-70 psi (approx. 4.5-5.0 bar) before moving the vehicle',
            am: 'ተሽከርካሪውን ከማንቀሳቀስህ በፊት ቢያንስ ከ 60-70 psi (ከ 4.5-5.0 ባር)',
            om: 'Yoo xiqqaate 60-70 psi (bar 4.5-5.0) osoo hin sochoosin dura',
            ti: 'ቅድሚ ምንቅስቓስ ብውሑዱ 60-70 psi (4.5-5.0 ባር)',
          },
        },
        {
          id: 'B',
          text: {
            en: '10 psi is sufficient for flat roads',
            am: 'ለሜዳ መንገድ 10 psi በቂ ነው',
            om: '10 psi ga’aadha',
            ti: '10 psi እኹል እዩ',
          },
        },
        {
          id: 'C',
          text: {
            en: 'Air pressure is only needed when carrying heavy artillery',
            am: 'የአየር ግፊት የሚያስፈልገው ከባድ መድፍ ሲጎተት ብቻ ነው',
            om: 'Meeshaa waraanaa ulfaataa yoo harkisan qofa',
            ti: 'ከቢድ ብረት እንትስሓብ ጥራሕ እዩ ዘድሊ',
          },
        },
        {
          id: 'D',
          text: {
            en: 'Above 200 psi',
            am: 'ከ 200 psi በላይ',
            om: '200 psi ol',
            ti: 'ልዕሊ 200 psi',
          },
        },
      ],
      correctOptionId: 'A',
      explanation: {
        en: 'Air brakes require at least 60 psi to keep the spring brakes released; operating below this threshold causes brake lockup.',
        am: 'የአየር ፍሬን ቢያንስ 60 psi ካልሞላ የስፕሪንግ ፍሬኑ ስለማይለቀቅ መኪናውን ማንቀሳቀስ አይቻልም።',
        om: 'Yoo xiqqaate 60 psi barbaachisa.',
        ti: 'ብውሑዱ 60 psi የድሊ።',
      },
    },
    {
      code: 'Q-SIGN-IMG-001',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS' as any,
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
    },
    {
      code: 'Q-SIGN-IMG-002',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS' as any,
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
    },
    {
      code: 'Q-SIGN-IMG-003',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS' as any,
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
    },
    {
      code: 'Q-SIGN-IMG-004',
      categoryCode: 'COMMON',
      topicCategory: 'ROAD_SIGNS' as any,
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
        en: 'The white circle with black diagonal stripes cancels all previously posted prohibitions and maximum speed limits.',
        am: 'ነጭ ክብ ላይ ሰያፍ ጥቁር መስመሮች ያሉት ምልክት ቀደም ሲል የተጣሉ ክልከላዎችንና የፍጥነት ገደቦችን በሙሉ ያነሳል።',
        om: 'Mallattoon kun dhuma dhorkaa hunda agarsiisa.',
        ti: 'ምልክት መወዳእታ ኩሎም ክልከላታት እዩ።',
      },
    },
  ];

  for (const q of baselineQuestions) {
    await prisma.examQuestion.upsert({
      where: { code: q.code },
      update: {
        categoryCode: q.categoryCode,
        topicCategory: q.topicCategory,
        questionText: q.questionText,
        options: q.options,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
      },
      create: {
        ...q,
        createdById: authorId,
      },
    });
  }
  console.log(`Seeded ${baselineQuestions.length} Baseline Multilingual Exam Questions.`);
  console.log('--- Seed Completed Successfully! ---');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
