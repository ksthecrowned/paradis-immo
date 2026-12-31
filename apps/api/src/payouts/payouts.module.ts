import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { EventModule } from '../events/event.module';
import { AuditLogModule } from '../common/audit-log.module';
import { PayoutsService } from './payouts.service';
import { PayoutsController } from './payouts.controller';
import { PayoutAdminController } from './payout-admin.controller';
import {
  PayoutAccountsController,
  PayoutSettingsController,
} from './payout-accounts.controller';
import { PayoutCronProcessor } from './payout-cron.processor';
import { AdminPermissionGuard } from '../admin/admin-permission.guard';

@Module({
  imports: [PrismaModule, EventModule, AuditLogModule],
  controllers: [
    PayoutsController,
    PayoutAdminController,
    PayoutAccountsController,
    PayoutSettingsController,
  ],
  providers: [AdminPermissionGuard, PayoutsService, PayoutCronProcessor],
  exports: [PayoutsService],
})
export class PayoutsModule {}
