import argon2 from "argon2";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { HttpError } from "../utils/httpError.js";

const safeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  position: user.position,
  role: user.role,
  createdAt: user.createdAt
});

export async function register(data) {
  const email = data.email.trim().toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new HttpError(409, "Пользователь с таким email уже зарегистрирован");

  const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
  const user = await prisma.user.create({
    data: {
      name: data.name.trim(),
      email,
      position: data.position?.trim() || "Читатель",
      passwordHash,
      role: "user"
    }
  });
  return safeUser(user);
}

export async function login(data) {
  const email = data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user ? await argon2.verify(user.passwordHash, data.password) : false;
  if (!valid) throw new HttpError(401, "Неверный email или пароль");

  // JWT identifies the account. Current role is always read from the database.
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: user.id,
    expiresIn: "2h"
  });
  return { token, user: safeUser(user) };
}

export async function getMe(id) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, "Пользователь не найден");
  return safeUser(user);
}
