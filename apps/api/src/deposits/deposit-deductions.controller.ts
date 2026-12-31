import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppAuthGuard } from '../common/guards/auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { DepositsService } from './deposits.service';
import { UpdateDeductionDto } from './dto/update-deduction.dto';

@ApiTags('Deposits')
@ApiBearerAuth()
@Controller('deposit-deductions')
@UseGuards(AppAuthGuard)
export class DepositDeductionsController {
  constructor(private readonly deposits: DepositsService) {}

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Manager drops a deduction not yet accepted' })
  async remove(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<void> {
    await this.deposits.removeDeduction(current.userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Tenant accepts or contests (15 days); manager confirms afterwards',
  })
  update(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateDeductionDto,
  ) {
    return this.deposits.updateDeduction(current.userId, id, dto);
  }
}
