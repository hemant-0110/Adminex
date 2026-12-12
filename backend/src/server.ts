import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import {
  startHealthProbeScheduler,
  stopHealthProbeScheduler,
} from "./services/healthProbe.service.js";

async function bootstrap(): Promise<void> {
  await connectDatabase();
  startHealthProbeScheduler();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info("Adminex backend server listening", {
      port: env.PORT,
      environment: env.NODE_ENV,
      apiBase: `/api/v1`,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}; shutting down gracefully`);
    stopHealthProbeScheduler();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((error) => {
  logger.error("Failed to start Adminex backend", {
    message: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
