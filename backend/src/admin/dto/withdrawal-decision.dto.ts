import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class WithdrawalDecisionDto {
  @IsIn(['APPROVE', 'REJECT'])
  action: 'APPROVE' | 'REJECT';

  @IsString()
  @MinLength(3, { message: 'Une justification d’au moins 3 caractères est obligatoire.' })
  @MaxLength(500)
  reason: string;
}
