import { Router } from "express";
import { applySettingsToCall } from "../controllers/calls.controller.js";

const router = Router();

router.post("/:callId/apply-settings", applySettingsToCall);

export default router;
