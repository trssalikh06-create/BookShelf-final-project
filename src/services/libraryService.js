import prisma from "../config/prisma.js";
import { HttpError } from "../utils/httpError.js";

export async function listAuthors() {
  return prisma.author.findMany({ include: { _count: { select: { books: true } } }, orderBy: { name: "asc" } });
}
export async function createAuthor(data) {
  const name = String(data.name || "").trim();
  if (!name) throw new HttpError(400, "Укажите имя автора");

  const existing = await prisma.author.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  if (existing) return existing;

  try {
    return await prisma.author.create({ data: { ...data, name } });
  } catch (error) {
    // Protect against a duplicate submitted by two requests at nearly the same time.
    if (error?.code === "P2002") {
      const duplicate = await prisma.author.findFirst({
        where: { name: { equals: name, mode: "insensitive" } }
      });
      if (duplicate) return duplicate;
    }
    throw error;
  }
}
export async function updateAuthor(id, data) {
  const author = await prisma.author.findUnique({ where: { id } });
  if (!author) throw new HttpError(404, "Автор не найден");
  return prisma.author.update({ where: { id }, data });
}
export async function deleteAuthor(id) {
  const count = await prisma.book.count({ where: { authorId: id } });
  if (count) throw new HttpError(409, "Нельзя удалить автора, пока к нему привязаны книги");
  await prisma.author.delete({ where: { id } });
  return { message: "Автор удалён" };
}
export async function listGenres() {
  return prisma.genre.findMany({ include: { _count: { select: { books: true } } }, orderBy: { name: "asc" } });
}
export async function createGenre(data) {
  const name = String(data.name || "").trim();
  if (!name) throw new HttpError(400, "Укажите название жанра");

  const existing = await prisma.genre.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  if (existing) return existing;

  try {
    return await prisma.genre.create({ data: { name } });
  } catch (error) {
    // Protect against a duplicate submitted by two requests at nearly the same time.
    if (error?.code === "P2002") {
      const duplicate = await prisma.genre.findFirst({
        where: { name: { equals: name, mode: "insensitive" } }
      });
      if (duplicate) return duplicate;
    }
    throw error;
  }
}
export async function updateGenre(id, data) {
  const genre = await prisma.genre.findUnique({ where: { id } });
  if (!genre) throw new HttpError(404, "Жанр не найден");
  return prisma.genre.update({ where: { id }, data });
}
export async function deleteGenre(id) {
  const count = await prisma.book.count({ where: { genreId: id } });
  if (count) throw new HttpError(409, "Нельзя удалить жанр, пока к нему привязаны книги");
  await prisma.genre.delete({ where: { id } });
  return { message: "Жанр удалён" };
}

async function refreshOverdueLoans(tx = prisma) {
  await tx.loan.updateMany({
    where: { status: "ACTIVE", dueAt: { lt: new Date() } },
    data: { status: "OVERDUE" }
  });
}

export async function createLoan(userId, bookId) {
  return prisma.$transaction(async (tx) => {
    const book = await tx.book.findUnique({ where: { id: bookId } });
    if (!book) throw new HttpError(404, "Книга не найдена");

    await refreshOverdueLoans(tx);
    const alreadyBorrowed = await tx.loan.count({
      where: { userId, bookId, status: { in: ["ACTIVE", "OVERDUE"] } }
    });
    if (alreadyBorrowed) throw new HttpError(409, "У вас уже есть активная выдача этой книги");

    const inventoryUpdate = await tx.book.updateMany({
      where: { id: bookId, availableCopies: { gt: 0 } },
      data: { availableCopies: { decrement: 1 } }
    });
    if (inventoryUpdate.count !== 1) throw new HttpError(409, "Нет свободных экземпляров этой книги");

    return tx.loan.create({
      data: { userId, bookId, dueAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
      include: {
        book: { include: { author: true, genre: true } },
        user: { select: { id: true, name: true, email: true } }
      }
    });
  }, { isolationLevel: "Serializable" });
}

export async function listMyLoans(userId) {
  await refreshOverdueLoans();
  return prisma.loan.findMany({
    where: { userId },
    include: { book: { include: { author: true, genre: true } } },
    orderBy: { issuedAt: "desc" }
  });
}

export async function returnLoan(id, user) {
  return prisma.$transaction(async (tx) => {
    await refreshOverdueLoans(tx);
    const loan = await tx.loan.findUnique({ where: { id } });
    if (!loan) throw new HttpError(404, "Выдача не найдена");
    if (user.role !== "admin" && loan.userId !== user.id) throw new HttpError(403, "Нет доступа к этой выдаче");
    if (!["ACTIVE", "OVERDUE"].includes(loan.status)) throw new HttpError(409, "Эта книга уже возвращена");

    await tx.book.update({ where: { id: loan.bookId }, data: { availableCopies: { increment: 1 } } });
    return tx.loan.update({ where: { id }, data: { status: "RETURNED", returnedAt: new Date() } });
  }, { isolationLevel: "Serializable" });
}

export async function listAllLoans() {
  await refreshOverdueLoans();
  return prisma.loan.findMany({
    include: { user: { select: { id: true, name: true, email: true } }, book: true },
    orderBy: { issuedAt: "desc" }
  });
}

export async function dashboardStats() {
  await refreshOverdueLoans();
  const [books, users, activeLoans, authors] = await Promise.all([
    prisma.book.count(), prisma.user.count(),
    prisma.loan.count({ where: { status: { in: ["ACTIVE", "OVERDUE"] } } }),
    prisma.author.count()
  ]);
  return { books, users, activeLoans, authors };
}

export async function listUsers() {
  return prisma.user.findMany({
    select: { id: true, name: true, email: true, position: true, role: true, createdAt: true },
    orderBy: { createdAt: "desc" }
  });
}

export async function changeUserRole(id, role, currentAdminId) {
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
  if (!target) throw new HttpError(404, "Пользователь не найден");
  if (id === currentAdminId && role !== "admin") {
    throw new HttpError(409, "Нельзя снять роль администратора со своей текущей учётной записи");
  }
  if (target.role === "admin" && role === "user") {
    const admins = await prisma.user.count({ where: { role: "admin" } });
    if (admins <= 1) throw new HttpError(409, "В системе должен оставаться хотя бы один администратор");
  }
  return prisma.user.update({
    where: { id }, data: { role },
    select: { id: true, name: true, email: true, role: true }
  });
}
