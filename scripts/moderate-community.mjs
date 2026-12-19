// Run only by the database operator, never as a public web endpoint.
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const [action, id] = process.argv.slice(2);
try {
  if (action === 'list') {
    console.log(JSON.stringify(await prisma.contentReport.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'asc' }, take: 100 }), null, 2));
  } else if (id && ['dismiss', 'remove'].includes(action)) {
    await prisma.$transaction(async tx => {
      const report = await tx.contentReport.findUnique({ where: { id } });
      if (!report || report.status !== 'OPEN') throw new Error('Open report not found.');
      if (action === 'remove') await tx.project.updateMany({ where: { id: report.projectId }, data: { moderatedAt: new Date(), visibility: 'PRIVATE', publishedAt: null } });
      const result = await tx.contentReport.updateMany({ where: { id, status: 'OPEN' }, data: { status: action === 'remove' ? 'REMOVED' : 'DISMISSED', resolvedAt: new Date() } });
      if (!result.count) throw new Error('Report already resolved.');
    });
    console.log('Report resolved.');
  } else if (action === 'restore' && id) {
    const result = await prisma.project.updateMany({ where: { id, moderatedAt: { not: null } }, data: { moderatedAt: null } });
    console.log(`${result.count} restriction(s) lifted; project remains private.`);
  } else {
    throw new Error('Usage: node --env-file=.env scripts/moderate-community.mjs list | dismiss REPORT_ID | remove REPORT_ID | restore PROJECT_ID');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Moderation failed.');
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }
