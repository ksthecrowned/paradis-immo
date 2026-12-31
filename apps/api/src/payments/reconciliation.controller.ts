import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEnum, IsString } from 'class-validator';
import { PaymentProvider } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppAuthGuard } from '../common/guards/auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { ReconciliationService } from './reconciliation.service';
import {
  AdminPermissionGuard,
  AdminPermission,
} from '../admin/admin-permission.guard';

/** POST admin/reconciliation — import d'un relevé fournisseur. */
class ImportReconciliationDto {
  @IsEnum(PaymentProvider)
  provider!: PaymentProvider;

  /** Contenu CSV du relevé : `providerRef,amount,date` (en-tête accepté). */
  @IsString()
  csv!: string;

  @Type(() => Date)
  @IsDate()
  periodStart!: Date;

  @Type(() => Date)
  @IsDate()
  periodEnd!: Date;
}

class ResolveLineDto {
  @IsBoolean()
  resolved!: boolean;
}

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/reconciliation')
@UseGuards(AppAuthGuard, RolesGuard, AdminPermissionGuard)
@Roles('PLATFORM_ADMIN')
export class ReconciliationController {
  constructor(private readonly reconciliation: ReconciliationService) {}

  @Post()
  @AdminPermission('finance.reconcile')
  @ApiOperation({ summary: 'Import d’un relevé fournisseur (rapprochement)' })
  import(
    @CurrentUser() current: AuthenticatedUser,
    @Body() dto: ImportReconciliationDto,
  ) {
    return this.reconciliation.importRun(dto, current.userId);
  }

  @Get()
  @AdminPermission('finance.read')
  @ApiOperation({ summary: 'Relevés importés' })
  list() {
    return this.reconciliation.listRuns();
  }

  @Patch('lines/:id')
  @AdminPermission('finance.reconcile')
  @ApiOperation({ summary: 'Marquer un écart comme réglé' })
  resolveLine(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ResolveLineDto,
  ) {
    return this.reconciliation.resolveLine(id, dto.resolved, current.userId);
  }

  @Get(':id')
  @AdminPermission('finance.read')
  @ApiOperation({ summary: 'Écarts d’un run de rapprochement' })
  getRun(@Param('id') id: string) {
    return this.reconciliation.getRun(id);
  }
}
