import { Router } from "express";
import authRoutes from "./auth.routes.js";
import healthRoutes from "./health.routes.js";
import workspaceRoutes from "./workspace.routes.js";

const apiV1Router = Router();

apiV1Router.use(healthRoutes);
apiV1Router.use("/auth", authRoutes);
apiV1Router.use("/workspaces", workspaceRoutes);

export default apiV1Router;
