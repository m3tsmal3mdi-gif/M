import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsIn, IsUUID, MaxLength } from "class-validator";

import { ROLES, type Role } from "./roles";

export class UserRoleParams {
  @ApiProperty({ format: "uuid" })
  @IsUUID("4")
  readonly userId!: string;

  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES)
  readonly role!: Role;
}

export class GrantRoleInput {
  @ApiProperty({
    example: "name@example.org",
    description:
      "بريد حساب Google للشخص. إن لم يكن مسجلاً يُسجَّل به، ويُربط حسابه عند أول دخول له بعد أن تتحقق Google من البريد",
  })
  @IsEmail()
  @MaxLength(254)
  readonly email!: string;

  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES)
  readonly role!: Role;
}

export class UserRolesView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty({ enum: ROLES, isArray: true, description: "أدوار المستخدم بعد العملية" })
  readonly roles!: Role[];
}
