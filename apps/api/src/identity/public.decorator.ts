import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "identity:public";

/**
 * Marks an endpoint as reachable without a session, such as the health check and sign-in.
 * Every other endpoint requires a valid session (T01-05).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
