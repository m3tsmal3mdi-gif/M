import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsJWT, IsString, MaxLength } from "class-validator";

import { ROLES, type Role } from "../access/roles";

export const CLIENT_PLATFORMS = ["web", "native"] as const;
export type ClientPlatform = (typeof CLIENT_PLATFORMS)[number];

export class SignInInput {
  @ApiProperty({ description: "رمز الهوية (ID token) الذي أصدرته Google للتطبيق" })
  @IsString()
  @MaxLength(8192)
  @IsJWT()
  readonly idToken!: string;

  @ApiProperty({ enum: ROLES, description: "الواجهة التي اختارها المستخدم في شاشة الدخول" })
  @IsIn(ROLES)
  readonly role!: Role;

  @ApiProperty({
    enum: CLIENT_PLATFORMS,
    description:
      "web: تُحفظ الجلسة في ملف تعريف HttpOnly ولا يُعاد الرمز. native: يُعاد رمز الجلسة ليُحفظ في التخزين الآمن للجهاز",
  })
  @IsIn(CLIENT_PLATFORMS)
  readonly platform!: ClientPlatform;
}

export class SessionView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty({ enum: ROLES, description: "الواجهة التي دخل إليها المستخدم في هذه الجلسة" })
  readonly role!: Role;

  @ApiProperty({ enum: ROLES, isArray: true, description: "كل أدوار المستخدم" })
  readonly roles!: Role[];

  @ApiProperty({ format: "date-time" })
  readonly expiresAt!: string;

  @ApiPropertyOptional({ description: "اسم المستخدم في حساب Google، إن عُرف" })
  readonly name?: string;
}

export class SignInResult {
  @ApiProperty({ type: SessionView })
  readonly session!: SessionView;

  @ApiProperty({
    required: false,
    description: "رمز الجلسة، للتطبيقات على الأجهزة فقط (platform = native)",
  })
  readonly token?: string;
}
