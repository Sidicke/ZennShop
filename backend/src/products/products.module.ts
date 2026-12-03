import { Module } from '@nestjs/common';
import { BoutiqueOwnerGuard } from '../boutiques/guards/boutique-owner.guard';
import { MetadataModule } from '../metadata/metadata.module';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [MetadataModule],
  controllers: [ProductsController],
  providers: [ProductsService, BoutiqueOwnerGuard],
  exports: [ProductsService],
})
export class ProductsModule {}
