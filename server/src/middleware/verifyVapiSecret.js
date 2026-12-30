import crypto from "node:crypto";

/**
 * Verifies the shared secret header (`x-vapi-secret`) against VAPI_WEBHOOK_SECRET.
 */
export function verifyVapiSecret(req, res, next) {
  const expectedSecret = process.env.VAPI_WEBHOOK_SECRET;
  if (!expectedSecret) {
    console.error("[Vapi Webhook] VAPI_WEBHOOK_SECRET is not configured");
    return res.status(500).json({
      success: false,
      message: "Webhook secret is not configured",
    });
  }

  const providedHeader = req.headers["x-vapi-secret"];
  const providedSecret =
    typeof providedHeader === "string" ? providedHeader : "";

  const expectedBuf = Buffer.from(expectedSecret, "utf8");
  const providedBuf = Buffer.from(providedSecret, "utf8");

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
  }

  return next();
}
