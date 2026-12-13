import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

export type DatabaseHealthStatus = "connected" | "connecting" | "disconnected" | "not_configured" | "error";

interface EphemeralMongoInstance {
  getUri(): string;
  stop(): Promise<void>;
}

interface EphemeralMongoModule {
  MongoMemoryServer: {
    create(options?: { binary?: { version?: string } }): Promise<EphemeralMongoInstance>;
  };
}

let lastConnectionError: string | null = null;
let memoryServerStopper: (() => Promise<void>) | null = null;
let usingInMemoryDb = false;

export async function connectDatabase(): Promise<void> {
  if (env.isTest) {
    return;
  }

  let uri = env.MONGODB_URI;

  if (!uri && !env.isProduction && env.USE_IN_MEMORY_DB) {
    try {
      // Dynamic variable specifier keeps production builds free of devDependency mongodb-memory-server.
      const memoryServerModule = "mongodb-memory-server";
      const { MongoMemoryServer } = (await import(memoryServerModule)) as EphemeralMongoModule;
      const instance = await MongoMemoryServer.create({
        binary: { version: "7.0.24" },
      });
      uri = instance.getUri();
      usingInMemoryDb = true;
      memoryServerStopper = async () => {
        await instance.stop();
      };
      logger.warn("Started ephemeral in-memory MongoDB for local development (USE_IN_MEMORY_DB=true)");
    } catch (error) {
      lastConnectionError = error instanceof Error ? error.message : "Failed to start in-memory MongoDB";
      logger.error("Could not start in-memory MongoDB", { reason: lastConnectionError });
      return;
    }
  }

  if (!uri) {
    logger.warn("MONGODB_URI is not set; persistence-backed endpoints will be unavailable");
    return;
  }

  try {
    lastConnectionError = null;
    const connectOptions: mongoose.ConnectOptions = {
      serverSelectionTimeoutMS: 5000,
    };
    await mongoose.connect(uri, connectOptions);
    logger.info("Connected to MongoDB", { inMemory: usingInMemoryDb });
  } catch (error) {
    lastConnectionError = error instanceof Error ? error.message : "Unknown database connection error";
    logger.error("MongoDB connection failed", { reason: lastConnectionError });
    if (env.isProduction) {
      throw error;
    }
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info("Disconnected from MongoDB");
  }
  if (memoryServerStopper) {
    await memoryServerStopper();
    memoryServerStopper = null;
    usingInMemoryDb = false;
  }
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseHealth(): {
  status: DatabaseHealthStatus;
  requiredInCurrentPhase: boolean;
  inMemory: boolean;
  lastError: string | null;
} {
  if (!env.MONGODB_URI && !usingInMemoryDb && mongoose.connection.readyState === 0) {
    return {
      status: "not_configured",
      requiredInCurrentPhase: true,
      inMemory: false,
      lastError: null,
    };
  }

  const readyStateMap: Record<number, DatabaseHealthStatus> = {
    0: lastConnectionError ? "error" : "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnected",
  };

  return {
    status: readyStateMap[mongoose.connection.readyState] ?? "disconnected",
    requiredInCurrentPhase: true,
    inMemory: usingInMemoryDb,
    lastError: lastConnectionError,
  };
}
