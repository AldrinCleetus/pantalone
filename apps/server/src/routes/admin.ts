import { Router } from "express";
import { requireAdmin, requireSameOrigin } from "../auth/middleware.js";

export const adminApiRouter = Router();

adminApiRouter.use(requireAdmin);
adminApiRouter.use(requireSameOrigin);

adminApiRouter.get("/me", (req, res) => {
  res.json({
    admin: req.authContext?.user ?? null,
  });
});
