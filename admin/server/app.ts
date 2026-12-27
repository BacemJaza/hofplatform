import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { authRouter } from "./routes/auth";
import { productsRouter } from "./routes/products";
import { ordersRouter } from "./routes/orders";
import { preOrdersRouter } from "./routes/pre-orders";
import { messagesRouter } from "./routes/messages";
import { settingsRouter } from "./routes/settings";
import { salesRouter } from "./routes/sales";
import { expensesRouter } from "./routes/expenses";
import { discountsRouter } from "./routes/discounts";
import { collaboratorsRouter } from "./routes/collaborators";
import { imageProxyRouter } from "./routes/image-proxy";
import { notificationsRouter } from "./routes/notifications";
import { env } from "./env";
import { supabase } from "./supabase";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

export function createApp(options: { serveStatic?: boolean } = {}) {
  const app = express();
  app.set("trust proxy", env.isProduction ? 1 : false);
  app.use(express.json());
  app.use(cookieParser());

  app.get("/api/health", async (_req, res) => {
    const { data, error } = await supabase
      .from("products")
      .select("id, image_urls, support_enabled")
      .limit(1);

    if (error) {
      console.error("Admin health database check failed:", error.code);
      res.status(503).json({
        ok: false,
        db: "error",
      });
      return;
    }

    res.json({
      ok: true,
      db: "ok",
      schema: {
        image_urls: data !== null,
        support_enabled: data !== null,
      },
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/products", productsRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/pre-orders", preOrdersRouter);
  app.use("/api/messages", messagesRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/sales", salesRouter);
  app.use("/api/expenses", expensesRouter);
  app.use("/api/discounts", discountsRouter);
  app.use("/api/collaborators", collaboratorsRouter);
  app.use("/api/image-proxy", imageProxyRouter);
  app.use("/api/notifications", notificationsRouter);

  if (options.serveStatic !== false) {
    const dist = path.join(root, "dist");
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(dist, "index.html"));
    });
  }

  return app;
}
