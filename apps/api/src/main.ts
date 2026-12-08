import "reflect-metadata";

import { ConsoleLogger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { LOG_LEVELS } from "./config/app-config";
import { ConfigValidationError, loadConfig } from "./config/load-config";

async function bootstrap(): Promise<void> {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigValidationError) {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  }

  const logger = new ConsoleLogger({
    json: true,
    colors: false,
    logLevels: LOG_LEVELS.slice(0, LOG_LEVELS.indexOf(config.logLevel) + 1),
  });
  const app = await NestFactory.create(AppModule.forRoot(config), { logger });
  configureApp(app, config);
  app.enableShutdownHooks();

  await app.listen(config.port);
  logger.log({ message: "Server started", port: config.port, environment: config.nodeEnv });
}

void bootstrap();
