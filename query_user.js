const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();

async function main() {
  console.log('--- DRIVER PROFILES ---');
  const drivers = await prisma.driverProfile.findMany({
    where: {
      OR: [
        { serviceNumber: { contains: '1309001' } },
        { fullName: { contains: 'Yoseph', mode: 'insensitive' } },
      ],
    },
    include: { user: true },
  });
  console.log('Drivers:', JSON.stringify(drivers, null, 2));

  console.log('--- USERS ---');
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { email: { contains: 'esubalew', mode: 'insensitive' } },
        { email: { contains: 'yoseph', mode: 'insensitive' } },
        { serviceNumber: { contains: '1309001' } },
      ],
    },
  });
  console.log('Users:', JSON.stringify(users, null, 2));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
