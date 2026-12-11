import { Controller, Get } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";

import { ApiErrorResponse } from "../common/errors/api-error";
import { Public } from "../identity/public.decorator";
import { type HealthStatus, HealthService } from "./health.service";

class HealthResponse implements HealthStatus {
  @ApiProperty({ enum: ["ok"] })
  readonly status!: "ok";

  @ApiProperty({ enum: ["up"] })
  readonly database!: "up";
}

@ApiTags("health")
@Controller({ path: "health", version: "1" })
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: "حالة الخادم والاتصال بقاعدة البيانات" })
  @ApiOkResponse({ type: HealthResponse })
  @ApiServiceUnavailableResponse({
    type: ApiErrorResponse,
    description: "قاعدة البيانات لا تستجيب (DATABASE_UNAVAILABLE)",
  })
  check(): Promise<HealthStatus> {
    return this.health.check();
  }
}
