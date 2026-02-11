export type CorrelationContractFailureReason =
  | 'response_length_mismatch'
  | 'missing_record_id';

export class CorrelationContractFailure extends Error {
  constructor(
    public readonly endpoint: string,
    public readonly reason: CorrelationContractFailureReason,
    message: string,
  ) {
    super(message);
    this.name = 'CorrelationContractFailure';
  }
}

export const isCorrelationContractFailure = (
  error: unknown,
): error is CorrelationContractFailure =>
  error instanceof CorrelationContractFailure;
