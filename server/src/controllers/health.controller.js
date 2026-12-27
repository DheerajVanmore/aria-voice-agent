import supabase from "../config/supabase.js";

/**
 * GET /api/health
 * Basic API health check.
 */
export function getHealth(req, res) {
  res.status(200).json({
    success: true,
    message: "ARIA backend is running",
  });
}

/**
 * GET /api/health/database
 * Verifies Supabase PostgreSQL connectivity with a minimal head/count query on orders.
 */
export async function getDatabaseHealth(req, res) {
  try {
    const { count, error } = await supabase
      .from("orders")
      .select("*", { count: "exact", head: true });

    if (error) {
      console.error("[Database Health Error - Full]", error);

      console.error("[Database Health Error - JSON]", {
        name: error.name,
        message: error.message,
        stack: error.stack,
        cause: error.cause,
        code: error.code,
        details: error.details,
        hint: error.hint,
      });

      return res.status(503).json({
        success: false,
        database: "disconnected",
        message: "Database connectivity check failed",
      });
    }

    return res.status(200).json({
      success: true,
      database: "connected",
      orderCount: count ?? null,
    });
  } catch (err) {
    console.error("[Database Health Exception]", {
      name: err.name,
      message: err.message,
      stack: err.stack,
      cause: err.cause,
    });
    return res.status(503).json({
      success: false,
      database: "disconnected",
      message: "Database connectivity check failed",
    });
  }
}

