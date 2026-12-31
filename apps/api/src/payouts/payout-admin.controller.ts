import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AdminPermissionGuard,
  AdminPermission,
} from '../admin/admin-permission.guard';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppAuthGuard } from '../common/guards/auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { PayoutsService } from './payouts.service';
import {
  ConfirmPayoutDto,
  FailPayoutDto,
  ListPayoutsQueryDto,
} from './dto/payouts.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/payouts')
@UseGuards(AppAuthGuard, RolesGuard, AdminPermissionGuard)
@Roles('PLATFORM_ADMIN')
export class PayoutAdminController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get()
  @AdminPermission('finance.payout')
  @ApiOperation({ summary: 'File des reversements (admin plateforme)' })
  list(@Query() query: ListPayoutsQueryDto) {
    return this.payouts.listAdmin(query);
  }

  @Post(':id/retry')
  @AdminPermission('finance.payout')
  @ApiOperation({ summary: 'Relance manuelle d un reversement échoué' })
  retry(@Param('id') id: string) {
    return this.payouts.retry(id);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @AdminPermission('finance.payout')
  @ApiOperation({ summary: 'Virement effectué, avec sa référence' })
  confirm(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ConfirmPayoutDto,
  ) {
    return this.payouts.confirmPayout(id, current.userId, dto.reference);
  }

  @Post(':id/fail')
  @HttpCode(200)
  @AdminPermission('finance.payout')
  @ApiOperation({ summary: 'Virement impossible, avec le motif' })
  fail(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: FailPayoutDto,
  ) {
    return this.payouts.failPayout(id, current.userId, dto.reason);
  }

  @Get('accounts')
  @AdminPermission('finance.payout')
  @ApiOperation({ summary: 'Comptes de reversement à vérifier' })
  accounts() {
    return this.payouts.listUnverifiedAccounts();
  }

  @Post('accounts/:accountId/verify')
  @HttpCode(200)
  @AdminPermission('finance.payout')
  @ApiOperation({ summary: 'Compte contrôlé : titulaire et numéro' })
  verifyAccount(
    @CurrentUser() current: AuthenticatedUser,
    @Param('accountId') accountId: string,
  ) {
    return this.payouts.adminVerifyAccount(accountId, current.userId);
  }
}
