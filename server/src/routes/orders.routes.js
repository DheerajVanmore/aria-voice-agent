import { Router } from "express";
import { listOrders, resetDemoOrders } from "../controllers/orders.controller.js";

const router = Router();

router.get("/", listOrders);
router.post("/reset", resetDemoOrders);

export default router;
