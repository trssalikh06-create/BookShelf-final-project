import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { HttpError } from "../utils/httpError.js";

// Role is loaded from PostgreSQL on every protected request. This means a
// demoted administrator loses admin access immediately, even with an old JWT.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(new HttpError(401, "Требуется авторизация"));
  }

  let payload;
  try {
    payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return next(new HttpError(401, "Недействительный или истёкший токен"));
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, position: true, role: true }
    });

    if (!user) return next(new HttpError(401, "Учётная запись не найдена"));
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Требуется авторизация"));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, "Недостаточно прав для выполнения операции"));
    }
    next();
  };
}
