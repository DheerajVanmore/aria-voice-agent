import { Router } from "express";
import { verifyVapiSecret } from "../middleware/verifyVapiSecret.js";
import { handleVapiToolCalls } from "../controllers/tools.controller.js";

const router = Router();

router.use(verifyVapiSecret);

router.post("/vapi", handleVapiToolCalls);
router.post("/:toolName", handleVapiToolCalls);

export default router;
