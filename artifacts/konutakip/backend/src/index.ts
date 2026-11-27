import { billingStatus, requirePremium, verifyAdFree, verifyAdFreeSubscription, refreshAdFreeFromPlay } from "./middleware/premium.js";
import { aiRateLimiter } from "./middleware/rateLimiter.js";
﻿import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { aiRouter } from "./routes/ai.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin:
      env.ALLOWED_ORIGINS === "*"
        ? true
        : env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim())
  })
);

app.get("/health", (_request, response) => {
  response.json({
    status: "ok",
    service: "konutakip-backend"
  });
});

app.get("/api/billing/status", aiRateLimiter, billingStatus);
app.get("/api/billing/ad-free/status", aiRateLimiter, billingStatus);
app.post("/api/billing/ad-free/verify", aiRateLimiter, verifyAdFree);
app.post("/api/billing/ad-free/subscription", aiRateLimiter, verifyAdFreeSubscription);
app.post("/api/billing/ad-free/rtdn", express.json({ limit: "32kb" }), refreshAdFreeFromPlay);

app.post("/api/billing/verify", aiRateLimiter, requirePremium, (_request, response) => {
  response.json({ isValid: true, expiresAt: response.locals.entitlement.expiresAt });
});

app.use("/api/v1/ai", aiRouter);

app.use((_request, response) => {
  response.status(404).json({
    error: "Endpoint bulunamadı."
  });
});

app.use(errorHandler);

export const server = app.listen(env.PORT, "0.0.0.0", () => {
  console.log(`KonuTakip backend çalışıyor: http://localhost:${env.PORT}`);
});

