import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 60000,
    env: {
      MONGOMS_DOWNLOAD_DIR: path.resolve(__dirname, ".cache/mongodb-binaries"),
      MONGOMS_VERSION: "7.0.24",
    },
  },
});
