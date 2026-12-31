import { Router } from "express";
import {
  applySettingsToCall,
  finalizeCall,
  getCallById,
  getCallMetrics,
  listCalls,
} from "../controllers/calls.controller.js";

const router = Router();

router.get("/", listCalls);
router.get("/metrics", getCallMetrics);
router.get("/:id", getCallById);
router.post("/:callId/apply-settings", applySettingsToCall);
router.post("/:callId/finalize", finalizeCall);

export default router;
