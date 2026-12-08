import { SetMetadata } from "@nestjs/common";

import { ROLES, type Role } from "./roles";

export const ROLES_KEY = "access:roles";

/**
 * The roles allowed to call an endpoint. Every endpoint that is not public must declare them:
 * the roles guard rejects endpoints without a declaration (least privilege, article 39).
 * The check is made against the role of the caller's session, the interface they signed in to.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Any signed-in role may call the endpoint, such as reading or closing one's own session.
 * It is an explicit declaration, never a default.
 */
export const AnyRole = () => SetMetadata(ROLES_KEY, ROLES);
