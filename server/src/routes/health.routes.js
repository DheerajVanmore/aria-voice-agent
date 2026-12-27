import { Router } from "express";

const router = Router();

/**
 * GET /api/health
 * Health check endpoint to verify the ARIA backend is running.
 */
router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ARIA backend is running",
  });
});

export default router;

