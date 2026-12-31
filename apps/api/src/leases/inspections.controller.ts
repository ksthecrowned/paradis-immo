import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { InspectionType, ItemCondition } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MAX_PHOTO_BYTES } from '../media/media.service';
import { AppAuthGuard } from '../common/guards/auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  InspectionsService,
  UpdateInspectionPayload,
} from './inspections.service';

class InspectionItemDto {
  @IsString() @MinLength(1) @MaxLength(200) label!: string;
  @IsEnum(ItemCondition) condition!: ItemCondition;
  @IsOptional() @IsString() @MaxLength(1000) comment?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  photoKeys?: string[];
}

class InspectionRoomDto {
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsArray()
  @ArrayMaxSize(60)
  @Type(() => InspectionItemDto)
  @ValidateNested({ each: true })
  items!: InspectionItemDto[];
}

class CreateInspectionDto {
  @IsEnum(InspectionType) type!: InspectionType;
}

class MetersDto {
  @IsOptional() @IsString() @MaxLength(40) water?: string;
  @IsOptional() @IsString() @MaxLength(40) electricity?: string;
}

class KeyDto {
  @IsString() @MinLength(1) @MaxLength(80) label!: string;
  @IsInt() @Min(0) @Max(50) count!: number;
}

class UpdateInspectionDto implements UpdateInspectionPayload {
  @IsOptional() @IsString() @MaxLength(2000) generalComment?: string;
  @IsOptional()
  @Type(() => MetersDto)
  @ValidateNested()
  meters?: MetersDto;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @Type(() => KeyDto)
  @ValidateNested({ each: true })
  keys?: KeyDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @Type(() => InspectionRoomDto)
  @ValidateNested({ each: true })
  rooms?: InspectionRoomDto[];
}

class SignInspectionDto {
  /** true = signature locataire ; false (défaut) = signature gestionnaire. */
  @IsOptional() @IsBoolean() asTenant?: boolean;
}

class ReserveDto {
  @IsString() @MinLength(3) @MaxLength(2000) text!: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  photoKeys?: string[];
}

@ApiTags('Inspections')
@ApiBearerAuth()
@Controller()
@UseGuards(AppAuthGuard)
export class InspectionsController {
  constructor(private readonly inspections: InspectionsService) {}

  @Post('leases/:id/inspections')
  @ApiOperation({ summary: 'Crée un EDL (CHECK_IN ou CHECK_OUT) sur le bail' })
  create(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') leaseId: string,
    @Body() dto: CreateInspectionDto,
  ) {
    return this.inspections.create(current.userId, leaseId, dto.type);
  }

  @Get('leases/:id/inspections')
  @ApiOperation({ summary: 'États des lieux du bail (entrée, sortie)' })
  listForLease(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') leaseId: string,
  ) {
    return this.inspections.listForLease(current.userId, leaseId);
  }

  @Post('inspections/:id/photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_PHOTO_BYTES + 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Photo privée, à placer ensuite dans photoKeys' })
  uploadPhoto(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile()
    file:
      { buffer: Buffer; originalname: string; mimetype: string } | undefined,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Choisissez une photo.',
      });
    }
    return this.inspections.uploadPhoto(current.userId, id, file);
  }

  @Put('inspections/:id')
  @ApiOperation({ summary: 'Brouillon : pièces, items, compteurs, clés' })
  update(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateInspectionDto,
  ) {
    return this.inspections.update(current.userId, id, {
      generalComment: dto.generalComment,
      meters: dto.meters,
      keys: dto.keys,
      rooms: dto.rooms,
    });
  }

  @Post('inspections/:id/sign')
  @ApiOperation({ summary: "Signature d'une partie (tenant ou gestionnaire)" })
  sign(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SignInspectionDto,
  ) {
    return this.inspections.sign(current.userId, id, dto.asTenant === true);
  }

  @Post('inspections/:id/reserves')
  @ApiOperation({ summary: 'Réserves du locataire (10 jours après signature)' })
  addReserve(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReserveDto,
  ) {
    return this.inspections.addReserve(
      current.userId,
      id,
      dto.text,
      dto.photoKeys ?? [],
    );
  }

  @Get('inspections/:id')
  @ApiOperation({ summary: "Détail de l'EDL (pièces + items + réserves)" })
  getOne(@CurrentUser() current: AuthenticatedUser, @Param('id') id: string) {
    return this.inspections.getOne(current.userId, id);
  }

  @Get('leases/:id/inspections-compare')
  @ApiOperation({ summary: 'Comparatif entrée/sortie (écarts = retenues)' })
  compare(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id') leaseId: string,
  ) {
    return this.inspections.compare(current.userId, leaseId);
  }
}
