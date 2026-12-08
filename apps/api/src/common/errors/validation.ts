import { HttpStatus, ValidationPipe } from "@nestjs/common";
import type { ValidationError } from "class-validator";

import { type ApiErrorDetail, ApiException } from "./api-error";
import { ErrorCode } from "./error-codes";

/**
 * Global input validation (constitution, article 53). Every body, query and parameter declared
 * with a DTO class is validated; properties the DTO does not declare are rejected, not stripped.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    validationError: { target: false, value: false },
    exceptionFactory: (errors) =>
      new ApiException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
        undefined,
        flattenValidationErrors(errors),
      ),
  });
}

/** Flattens nested class-validator errors into one entry per field, with dotted paths. */
export function flattenValidationErrors(
  errors: readonly ValidationError[],
  parentPath = "",
): ApiErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parentPath === "" ? error.property : `${parentPath}.${error.property}`;
    const own: ApiErrorDetail[] =
      error.constraints === undefined ? [] : [{ field, rules: Object.keys(error.constraints) }];
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}
