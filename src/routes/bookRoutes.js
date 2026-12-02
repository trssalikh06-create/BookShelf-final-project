import { Router } from "express";
import * as controller from "../controllers/bookController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { bookCreateSchema, bookUpdateSchema, idSchema } from "../schemas/index.js";
import { uploadEbook } from "../middleware/ebookUpload.js";

const router = Router();
router.get("/", controller.list);
router.get("/:id", validate(idSchema), controller.get);
router.get("/:id/ebook", validate(idSchema), controller.readEbook);
router.get("/:id/ebook/download", validate(idSchema), controller.downloadEbook);
router.post("/:id/ebook", requireAuth, requireRole("admin"), validate(idSchema), uploadEbook.single("ebook"), controller.uploadEbook);
router.delete("/:id/ebook", requireAuth, requireRole("admin"), validate(idSchema), controller.deleteEbook);
router.post("/", requireAuth, requireRole("admin"), validate(bookCreateSchema), controller.create);
router.patch("/:id", requireAuth, requireRole("admin"), validate(bookUpdateSchema), controller.update);
router.delete("/:id", requireAuth, requireRole("admin"), validate(idSchema), controller.remove);
export default router;
