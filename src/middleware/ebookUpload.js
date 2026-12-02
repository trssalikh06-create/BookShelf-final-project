import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { HttpError } from "../utils/httpError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const destination = path.resolve(__dirname, "../../uploads/ebooks");
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, destination),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomUUID()}.pdf`)
});
export const uploadEbook = multer({
  storage,
  limits: { fileSize: 30 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.mimetype !== "application/pdf" || ext !== ".pdf") return cb(new HttpError(400, "Разрешены только PDF-файлы"));
    cb(null, true);
  }
});
