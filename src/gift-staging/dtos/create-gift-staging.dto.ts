import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class AmountDto {
  @IsNumber()
  amountMicros!: number;

  @IsString()
  currencyCode!: string;
}

class AddressDto {
  @IsOptional()
  @IsString()
  line1?: string;

  @IsOptional()
  @IsString()
  line2?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  type?: string;
}

export class CreateGiftStagingDto {
  @IsOptional()
  @IsString()
  processingStatus?: string;

  @IsOptional()
  @IsString()
  validationStatus?: string;

  @IsOptional()
  @IsString()
  dedupeStatus?: string;

  @ValidateNested()
  @Type(() => AmountDto)
  amount!: AmountDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AmountDto)
  feeAmount?: AmountDto;

  @IsOptional()
  @IsString()
  intakeSource?: string;

  @IsOptional()
  @IsString()
  sourceFingerprint?: string;

  @IsOptional()
  @IsString()
  externalId?: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  giftDate?: string;

  @IsOptional()
  @IsString()
  expectedAt?: string;

  @IsOptional()
  @IsBoolean()
  giftAidRequested?: boolean;

  @IsOptional()
  @IsBoolean()
  giftAidDeclarationCaptured?: boolean;

  @IsOptional()
  @IsString()
  giftAidDeclarationDate?: string;

  @IsOptional()
  @IsString()
  giftAidCoverageScope?: string;

  @IsOptional()
  @IsString()
  giftAidDeclarationSource?: string;

  @IsOptional()
  @IsString()
  giftAidTextVersion?: string;

  @IsOptional()
  @IsString()
  giftAidDeclarationId?: string;

  @IsOptional()
  @IsString()
  fundId?: string;

  @IsOptional()
  @IsString()
  appealId?: string;

  @IsOptional()
  @IsString()
  appealSegmentId?: string;

  @IsOptional()
  @IsString()
  trackingCodeId?: string;

  @IsOptional()
  @IsString()
  donorId?: string;

  @IsOptional()
  @IsString()
  donorFirstName?: string;

  @IsOptional()
  @IsString()
  donorLastName?: string;

  @IsOptional()
  @IsString()
  donorEmail?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AddressDto)
  donorAddress?: AddressDto;

  @IsOptional()
  @IsString()
  organizationName?: string;

  @IsOptional()
  @IsString()
  giftBatchId?: string;

  @IsOptional()
  @IsString()
  provider?: string;

  @IsOptional()
  @IsString()
  providerPaymentId?: string;

  @IsOptional()
  providerContext?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  recurringAgreementId?: string;

  @IsOptional()
  @IsString()
  giftPayoutId?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  opportunityId?: string;

  @IsOptional()
  @IsString()
  giftIntent?: string;

  @IsOptional()
  @IsBoolean()
  isInKind?: boolean;

  @IsOptional()
  @IsString()
  inKindDescription?: string;

  @IsOptional()
  @IsNumber()
  estimatedValue?: number;

  @IsOptional()
  @IsBoolean()
  autoProcess?: boolean;

  @IsOptional()
  processingDiagnostics?: Record<string, unknown>;
}
