import { HttpException, type HttpExceptionOptions } from "@nestjs/common";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

import { ERROR_MESSAGES, ErrorCode } from "./error-codes";

/** One rejected input field. `field` is a dotted path, such as `address.city`. */
export class ApiErrorDetail {
  @ApiProperty({ example: "name" })
  readonly field!: string;

  @ApiProperty({
    description: "أسماء القواعد التي لم يحققها الحقل",
    example: ["isString"],
    type: [String],
  })
  readonly rules!: string[];
}

export class ApiErrorBody {
  @ApiProperty({ enum: Object.values(ErrorCode), example: ErrorCode.ValidationFailed })
  readonly code!: ErrorCode;

  @ApiProperty({ example: ERROR_MESSAGES.VALIDATION_FAILED })
  readonly message!: string;

  @ApiProperty({ format: "uuid", description: "يطابق الترويسة X-Request-Id" })
  readonly requestId!: string;

  @ApiPropertyOptional({ type: [ApiErrorDetail] })
  readonly details?: ApiErrorDetail[];
}

/** The single error envelope returned by every endpoint. */
export class ApiErrorResponse {
  @ApiProperty({ type: ApiErrorBody })
  readonly error!: ApiErrorBody;
}

/**
 * Exception for an error with a known code. Its Arabic message comes from {@link ERROR_MESSAGES}
 * unless a more specific user-facing message is given.
 */
export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    readonly userMessage: string = ERROR_MESSAGES[code],
    readonly details?: readonly ApiErrorDetail[],
    options?: HttpExceptionOptions,
  ) {
    super(code, status, options);
  }
}
