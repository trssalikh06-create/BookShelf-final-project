import { Router } from "express";
import * as c from "../controllers/libraryController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  authorCreateSchema, authorUpdateSchema, genreCreateSchema, genreUpdateSchema,
  idSchema, createLoanSchema, changeRoleSchema
} from "../schemas/index.js";

const router = Router();
router.get("/authors", c.authors);
router.post("/authors", requireAuth, requireRole("admin"), validate(authorCreateSchema), c.createAuthor);
router.patch("/authors/:id", requireAuth, requireRole("admin"), validate(authorUpdateSchema), c.updateAuthor);
router.delete("/authors/:id", requireAuth, requireRole("admin"), validate(idSchema), c.deleteAuthor);

router.get("/genres", c.genres);
router.post("/genres", requireAuth, requireRole("admin"), validate(genreCreateSchema), c.createGenre);
router.patch("/genres/:id", requireAuth, requireRole("admin"), validate(genreUpdateSchema), c.updateGenre);
router.delete("/genres/:id", requireAuth, requireRole("admin"), validate(idSchema), c.deleteGenre);

router.get("/stats", c.stats);
router.post("/loans", requireAuth, validate(createLoanSchema), c.createLoan);
router.get("/loans/my", requireAuth, c.myLoans);
router.patch("/loans/:id/return", requireAuth, validate(idSchema), c.returnLoan);
router.get("/admin/loans", requireAuth, requireRole("admin"), c.allLoans);
router.get("/admin/users", requireAuth, requireRole("admin"), c.users);
router.patch("/admin/users/:id/role", requireAuth, requireRole("admin"), validate(changeRoleSchema), c.changeRole);
export default router;
