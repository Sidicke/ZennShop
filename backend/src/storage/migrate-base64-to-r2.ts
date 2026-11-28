import * as fs from 'fs';
import { ConfigService } from '@nestjs/config';
import { PrismaClient, StoragePurpose } from '@prisma/client';
import { MockStorageProvider } from './providers/mock-storage.provider';
import { R2StorageProvider } from './providers/r2-storage.provider';
import { StorageService } from './storage.service';

interface CheckpointState {
  processedProductIds: string[];
  processedBoutiqueIds: string[];
  processedUserIds: string[];
}

export interface MigrationReport {
  dryRun: boolean;
  productsMigrated: number;
  productImagesMigrated: number;
  boutiquesMigrated: number;
  avatarsMigrated: number;
  skipped: number;
  errors: Array<{ entity: string; id: string; reason: string }>;
}

function parseDataUrl(value: string): { mimeType: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(value.trim());
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], 'base64'),
  };
}

export async function runBase64Migration(options: {
  prisma: PrismaClient;
  storage: StorageService;
  dryRun: boolean;
  batchSize: number;
  checkpointPath?: string;
}): Promise<MigrationReport> {
  const { prisma, storage, dryRun, batchSize, checkpointPath } = options;

  let checkpoint: CheckpointState = {
    processedProductIds: [],
    processedBoutiqueIds: [],
    processedUserIds: [],
  };
  if (checkpointPath && fs.existsSync(checkpointPath)) {
    try {
      checkpoint = JSON.parse(fs.readFileSync(checkpointPath, 'utf8')) as CheckpointState;
    } catch {
      // Ignore corrupt checkpoint
    }
  }
  const saveCheckpoint = () => {
    if (!checkpointPath || dryRun) return;
    fs.writeFileSync(checkpointPath, JSON.stringify(checkpoint, null, 2));
  };

  const report: MigrationReport = {
    dryRun,
    productsMigrated: 0,
    productImagesMigrated: 0,
    boutiquesMigrated: 0,
    avatarsMigrated: 0,
    skipped: 0,
    errors: [],
  };

  // 1. Produits
  const products = await prisma.product.findMany({
    where: { id: { notIn: checkpoint.processedProductIds } },
    include: { boutique: { select: { id: true, ownerId: true } } },
    take: batchSize,
  });

  for (const product of products) {
    const hasBase64 = product.images.some((img) => img.startsWith('data:image/'));
    if (!hasBase64) {
      report.skipped += 1;
      checkpoint.processedProductIds.push(product.id);
      saveCheckpoint();
      continue;
    }

    try {
      const nextImages: string[] = [];
      let changedCount = 0;

      for (const img of product.images) {
        const parsed = parseDataUrl(img);
        if (!parsed) {
          nextImages.push(img);
          continue;
        }
        if (dryRun) {
          nextImages.push(img);
          changedCount += 1;
        } else {
          const uploaded = await storage.uploadBufferForMigration({
            ownerId: product.boutique.ownerId,
            boutiqueId: product.boutique.id,
            purpose: StoragePurpose.PRODUCT_IMAGE,
            buffer: parsed.buffer,
            mimeType: parsed.mimeType,
          });
          if (!uploaded.publicUrl) {
            throw new Error('URL publique R2 manquante (vérifiez R2_PUBLIC_BASE_URL).');
          }
          nextImages.push(uploaded.publicUrl);
          changedCount += 1;
        }
      }

      if (!dryRun && changedCount > 0) {
        await prisma.product.update({
          where: { id: product.id },
          data: { images: nextImages },
        });
      }
      report.productsMigrated += 1;
      report.productImagesMigrated += changedCount;
      checkpoint.processedProductIds.push(product.id);
      saveCheckpoint();
    } catch (err: any) {
      report.errors.push({ entity: 'Product', id: product.id, reason: err?.message ?? 'Erreur' });
    }
  }

  // 2. Boutiques (logoImage & coverImage)
  const boutiques = await prisma.boutique.findMany({
    where: { id: { notIn: checkpoint.processedBoutiqueIds } },
    take: batchSize,
  });

  for (const b of boutiques) {
    const parsedLogo = b.logoImage ? parseDataUrl(b.logoImage) : null;
    const parsedCover = b.coverImage ? parseDataUrl(b.coverImage) : null;
    if (!parsedLogo && !parsedCover) {
      report.skipped += 1;
      checkpoint.processedBoutiqueIds.push(b.id);
      saveCheckpoint();
      continue;
    }

    try {
      let nextLogo = b.logoImage;
      let nextCover = b.coverImage;
      if (!dryRun) {
        if (parsedLogo) {
          const res = await storage.uploadBufferForMigration({
            ownerId: b.ownerId,
            boutiqueId: b.id,
            purpose: StoragePurpose.BOUTIQUE_LOGO,
            buffer: parsedLogo.buffer,
            mimeType: parsedLogo.mimeType,
          });
          if (!res.publicUrl) throw new Error('R2_PUBLIC_BASE_URL manquante.');
          nextLogo = res.publicUrl;
        }
        if (parsedCover) {
          const res = await storage.uploadBufferForMigration({
            ownerId: b.ownerId,
            boutiqueId: b.id,
            purpose: StoragePurpose.BOUTIQUE_COVER,
            buffer: parsedCover.buffer,
            mimeType: parsedCover.mimeType,
          });
          if (!res.publicUrl) throw new Error('R2_PUBLIC_BASE_URL manquante.');
          nextCover = res.publicUrl;
        }
        await prisma.boutique.update({
          where: { id: b.id },
          data: { logoImage: nextLogo, coverImage: nextCover },
        });
      }
      report.boutiquesMigrated += 1;
      checkpoint.processedBoutiqueIds.push(b.id);
      saveCheckpoint();
    } catch (err: any) {
      report.errors.push({ entity: 'Boutique', id: b.id, reason: err?.message ?? 'Erreur' });
    }
  }

  // 3. Avatars utilisateurs
  const users = await prisma.user.findMany({
    where: { id: { notIn: checkpoint.processedUserIds }, avatarUrl: { startsWith: 'data:image/' } },
    take: batchSize,
  });

  for (const u of users) {
    const parsed = u.avatarUrl ? parseDataUrl(u.avatarUrl) : null;
    if (!parsed) {
      report.skipped += 1;
      checkpoint.processedUserIds.push(u.id);
      saveCheckpoint();
      continue;
    }

    try {
      if (!dryRun) {
        const res = await storage.uploadBufferForMigration({
          ownerId: u.id,
          purpose: StoragePurpose.USER_AVATAR,
          buffer: parsed.buffer,
          mimeType: parsed.mimeType,
        });
        if (!res.publicUrl) throw new Error('R2_PUBLIC_BASE_URL manquante.');
        await prisma.user.update({
          where: { id: u.id },
          data: { avatarUrl: res.publicUrl },
        });
      }
      report.avatarsMigrated += 1;
      checkpoint.processedUserIds.push(u.id);
      saveCheckpoint();
    } catch (err: any) {
      report.errors.push({ entity: 'User', id: u.id, reason: err?.message ?? 'Erreur' });
    }
  }

  return report;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const batchArg = args.find((a) => a.startsWith('--batch-size='));
  const checkpointArg = args.find((a) => a.startsWith('--checkpoint='));
  const batchSize = batchArg ? Math.max(1, Number(batchArg.split('=')[1])) : 50;
  const checkpointPath = checkpointArg ? checkpointArg.split('=')[1] : undefined;

  const prisma = new PrismaClient();
  const config = new ConfigService(process.env);
  const mode = (config.get<string>('STORAGE_PROVIDER') || 'mock').toLowerCase();
  const accountId = config.get<string>('R2_ACCOUNT_ID');
  const accessKeyId = config.get<string>('R2_ACCESS_KEY_ID');
  const secretAccessKey = config.get<string>('R2_SECRET_ACCESS_KEY');

  const provider =
    mode === 'r2' && accountId && accessKeyId && secretAccessKey
      ? new R2StorageProvider({ accountId, accessKeyId, secretAccessKey })
      : new MockStorageProvider();

  const storage = new StorageService(prisma as any, config, provider);

  runBase64Migration({ prisma, storage, dryRun, batchSize, checkpointPath })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
    })
    .finally(() => prisma.$disconnect());
}
