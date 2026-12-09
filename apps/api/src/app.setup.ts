import { type INestApplication, VersioningType } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { Application } from "express";
import helmet from "helmet";

import { AllExceptionsFilter } from "./common/errors/all-exceptions.filter";
import { createValidationPipe } from "./common/errors/validation";
import { assignRequestId, REQUEST_ID_HEADER } from "./common/http/request-id";
import { logRequests } from "./common/http/request-logger";
import { type AppConfig, isDevelopment } from "./config/app-config";

export const API_VERSION = "1";
export const DOCS_PATH = `v${API_VERSION}/docs`;

/**
 * Applies the cross-cutting HTTP setup. Shared by main.ts and the integration tests, so tests
 * exercise exactly what runs in production.
 */
export function configureApp(app: INestApplication, config: AppConfig): void {
  // How many proxies stand between the visitor and the server (README, «عنوان الزائر»). With 0,
  // X-Forwarded-For is ignored and request.ip is the address of the connection itself.
  (app.getHttpAdapter().getInstance() as Application).set("trust proxy", config.trustProxyHops);

  app.use(assignRequestId);
  app.use(logRequests);
  app.use(helmet());
  app.enableCors({
    origin: [...config.corsOrigins],
    // The web client sends its HttpOnly session cookie with each request (T01-05).
    credentials: true,
    exposedHeaders: [REQUEST_ID_HEADER],
  });

  // Every route lives under /v1 (URI versioning); a future /v2 can coexist with it.
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: API_VERSION });

  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());

  if (isDevelopment(config)) {
    setUpDocs(app);
  }
}

function setUpDocs(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("واجهات معهد المنارة")
      .setDescription("الواجهات البرمجية للنظام الرقمي. هذا التوثيق متاح في بيئة التطوير فقط.")
      .setVersion(API_VERSION)
      .build(),
  );
  SwaggerModule.setup(DOCS_PATH, app, document);
}
