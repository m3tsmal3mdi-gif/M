import { type INestApplication, VersioningType } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { join } from "node:path";

import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Application, NextFunction, Request, Response } from "express";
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

  if (config.webDistDir !== null) {
    serveWebClient(app, config.webDistDir);
  }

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

/** Path prefix of every API route; everything else may be the web client. */
const API_PREFIX = `/v${API_VERSION}`;

/**
 * Serves the web client's export from this server's own origin, so one address carries both the
 * interface and the API (the free preview). Files are served as they are; any other GET outside
 * the API that does not name a file is a client route (/register, /portal/...) and gets
 * index.html.
 */
function serveWebClient(app: INestApplication, distDir: string): void {
  const isApi = (path: string): boolean => {
    const lower = path.toLowerCase();
    return lower === API_PREFIX || lower.startsWith(`${API_PREFIX}/`);
  };
  // A path whose last segment has an extension names a file: when missing it is a 404, never the
  // page (a font answered with HTML fails silently).
  const isFile = (path: string): boolean => /\.[^/]+$/.test(path);
  const indexFile = join(distDir, "index.html");

  (app as NestExpressApplication).useStaticAssets(distDir, {
    index: false,
    // Expo puts package assets (the Tajawal fonts) under assets/__node_modules/.pnpm/...; the
    // folder is the build output only, and paths cannot leave it.
    dotfiles: "allow",
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (
      (request.method !== "GET" && request.method !== "HEAD") ||
      isApi(request.path) ||
      isFile(request.path)
    ) {
      next();
      return;
    }
    response.setHeader("Cache-Control", "no-cache");
    response.sendFile(indexFile);
  });
}
