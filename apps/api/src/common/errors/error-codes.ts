import { HttpStatus } from "@nestjs/common";

/**
 * Stable error codes returned in every error response. Clients branch on `code`, never on
 * `message`. New codes are added here only; existing codes are never renamed.
 */
export const ErrorCode = {
  BadRequest: "BAD_REQUEST",
  MalformedBody: "MALFORMED_BODY",
  ValidationFailed: "VALIDATION_FAILED",
  Unauthenticated: "UNAUTHENTICATED",
  Forbidden: "FORBIDDEN",
  NotFound: "NOT_FOUND",
  MethodNotAllowed: "METHOD_NOT_ALLOWED",
  Conflict: "CONFLICT",
  HasDependents: "HAS_DEPENDENTS",
  PayloadTooLarge: "PAYLOAD_TOO_LARGE",
  UnsupportedMediaType: "UNSUPPORTED_MEDIA_TYPE",
  TooManyRequests: "TOO_MANY_REQUESTS",
  InternalError: "INTERNAL_ERROR",
  ServiceUnavailable: "SERVICE_UNAVAILABLE",
  DatabaseUnavailable: "DATABASE_UNAVAILABLE",
  /** A student's own account that the owner has not accepted yet (D-028). */
  AccountPending: "ACCOUNT_PENDING",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** User-facing Arabic message for each code. */
export const ERROR_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  BAD_REQUEST: "الطلب غير صالح.",
  MALFORMED_BODY: "تعذرت قراءة البيانات المرسلة. تأكد من صحة صيغتها.",
  VALIDATION_FAILED: "البيانات المرسلة غير صالحة.",
  UNAUTHENTICATED: "يلزم تسجيل الدخول للمتابعة.",
  FORBIDDEN: "لا تملك صلاحية تنفيذ هذا الإجراء.",
  NOT_FOUND: "المورد المطلوب غير موجود.",
  METHOD_NOT_ALLOWED: "هذه العملية غير مدعومة على هذا المورد.",
  CONFLICT: "يتعارض الطلب مع الحالة الحالية للبيانات.",
  HAS_DEPENDENTS: "لا يمكن حذف هذا العنصر لأن عناصر أخرى تتبعه. احذفها أولاً.",
  PAYLOAD_TOO_LARGE: "حجم البيانات المرسلة أكبر من المسموح.",
  UNSUPPORTED_MEDIA_TYPE: "نوع البيانات المرسلة غير مدعوم.",
  TOO_MANY_REQUESTS: "طلبات كثيرة في وقت قصير. حاول مرة أخرى بعد قليل.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً.",
  SERVICE_UNAVAILABLE: "الخدمة غير متاحة حالياً. حاول مرة أخرى لاحقاً.",
  DATABASE_UNAVAILABLE: "تعذر الاتصال بقاعدة البيانات. حاول مرة أخرى لاحقاً.",
  ACCOUNT_PENDING: "حسابك قيد المراجعة. ستتمكن من الدخول بعد قبول إدارة المعهد.",
};

const STATUS_CODES: ReadonlyMap<number, ErrorCode> = new Map<number, ErrorCode>([
  [HttpStatus.BAD_REQUEST, ErrorCode.BadRequest],
  [HttpStatus.UNAUTHORIZED, ErrorCode.Unauthenticated],
  [HttpStatus.FORBIDDEN, ErrorCode.Forbidden],
  [HttpStatus.NOT_FOUND, ErrorCode.NotFound],
  [HttpStatus.METHOD_NOT_ALLOWED, ErrorCode.MethodNotAllowed],
  [HttpStatus.CONFLICT, ErrorCode.Conflict],
  [HttpStatus.PAYLOAD_TOO_LARGE, ErrorCode.PayloadTooLarge],
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE, ErrorCode.UnsupportedMediaType],
  [HttpStatus.TOO_MANY_REQUESTS, ErrorCode.TooManyRequests],
  [HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.ServiceUnavailable],
]);

/** Code used for an HTTP status when the thrower did not choose a specific one. */
export function errorCodeForStatus(status: number): ErrorCode {
  return (
    STATUS_CODES.get(status) ??
    (status >= 400 && status < 500 ? ErrorCode.BadRequest : ErrorCode.InternalError)
  );
}
