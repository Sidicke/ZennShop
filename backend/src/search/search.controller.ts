import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { SearchService, SearchSort } from './search.service';

/** Entier positif lu dans la query string — toute valeur invalide → `undefined`. */
function readInt(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Critère de tri lu dans la query string — toute valeur inconnue → `undefined`. */
function readSort(value: string | undefined): SearchSort | undefined {
  if (!value) return undefined;
  const sort = value as SearchSort;
  return ['relevance', 'price_asc', 'price_desc', 'name_asc'].includes(sort)
    ? sort
    : undefined;
}

@ApiTags('search')
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * GET /search?q=… — recherche globale boutiques + produits (annuaire)
   *
   * `page`, `limit` et `sort` pilotent la pagination et le tri **des produits**,
   * calculés par la base : le navigateur ne reçoit qu'une page à la fois.
   */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get()
  @ApiOperation({ summary: 'Recherche globale : boutiques + produits' })
  @ApiQuery({ name: 'q', required: true, description: 'Terme recherché' })
  @ApiQuery({ name: 'page', required: false, description: 'Page demandée (défaut 1)' })
  @ApiQuery({ name: 'limit', required: false, description: 'Produits par page (défaut 12, max 48)' })
  @ApiQuery({
    name: 'sort',
    required: false,
    description: 'Tri : relevance, price_asc, price_desc, name_asc',
  })
  search(
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
  ) {
    return this.searchService.search(q ?? '', {
      page: readInt(page),
      limit: readInt(limit),
      sort: readSort(sort),
    });
  }
}
