import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsUUID } from "class-validator";

import { ROLES, type Role } from "./roles";

export class UserRoleParams {
  @ApiProperty({ format: "uuid" })
  @IsUUID("4")
  readonly userId!: string;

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
