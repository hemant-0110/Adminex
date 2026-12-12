import { Router } from "express";
import authRoutes from "./auth.routes.js";
import healthRoutes from "./health.routes.js";
import ingestRoutes from "./ingest.routes.js";
import publicRoutes from "./public.routes.js";
import webhookRoutes from "./webhook.routes.js";
import workspaceRoutes from "./workspace.routes.js";

const apiV1Router = Router();

apiV1Router.use(healthRoutes);
apiV1Router.use("/auth", authRoutes);
apiV1Router.use("/public", publicRoutes);
apiV1Router.use("/workspaces", workspaceRoutes);
apiV1Router.use("/ingest", ingestRoutes);
apiV1Router.use("/webhooks", webhookRoutes);

export default apiV1Router;
