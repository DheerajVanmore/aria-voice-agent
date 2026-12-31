import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import healthRoutes from "./routes/health.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import callsRoutes from "./routes/calls.routes.js";
import toolsRoutes from "./routes/tools.routes.js";
import ordersRoutes from "./routes/orders.routes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Security headers
app.use(helmet());

const rawClientUrls = process.env.CLIENT_URL || "http://localhost:5173";
const allowedOrigins = rawClientUrls
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// Cross-Origin Resource Sharing configured via CLIENT_URL
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

// HTTP request logging
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// JSON body parsing
app.use(express.json());

// Routes
app.use("/health", healthRoutes);
app.use("/api/health", healthRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/calls", callsRoutes);
app.use("/api/tools", toolsRoutes);
app.use("/api/orders", ordersRoutes);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;

