import { Router } from "express";
import {
  getSettings,
  resetSettings,
  updateSettings,
} from "../controllers/settings.controller.js";

const router = Router();

router.get("/", getSettings);
router.put("/", updateSettings);
router.post("/reset", resetSettings);

export default router;
