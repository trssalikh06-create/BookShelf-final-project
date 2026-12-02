import prisma from "../config/prisma.js";
import { HttpError } from "../utils/httpError.js";

export async function listReviews(bookId, user) {
  const reviews = await prisma.review.findMany({
    where: { bookId, ...(user?.role === "admin" ? {} : { approved: true }) },
    include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }
  });
  const own = user ? await prisma.review.findUnique({ where: { userId_bookId: { userId: user.id, bookId } } }) : null;
  const approved = reviews.filter(x => x.approved);
  return { reviews, own, average: approved.length ? approved.reduce((n, x) => n + x.rating, 0) / approved.length : 0, count: approved.length };
}
export async function saveReview(userId, bookId, data) {
  if (!await prisma.book.findUnique({ where: { id: bookId }, select: { id: true } })) throw new HttpError(404, "Книга не найдена");
  const content = String(data.content || "").trim();
  if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5 || content.length < 3 || content.length > 2000) throw new HttpError(400, "Оценка должна быть от 1 до 5, отзыв — от 3 до 2000 символов");
  return prisma.review.upsert({ where: { userId_bookId: { userId, bookId } }, create: { userId, bookId, rating: data.rating, content }, update: { rating: data.rating, content, approved: false } });
}
export async function removeReview(id, user) {
  const review = await prisma.review.findUnique({ where: { id } });
  if (!review) throw new HttpError(404, "Отзыв не найден");
  if (user.role !== "admin" && review.userId !== user.id) throw new HttpError(403, "Можно удалить только свой отзыв");
  await prisma.review.delete({ where: { id } }); return { message: "Отзыв удалён" };
}
export async function moderateReview(id, approved) {
  return prisma.review.update({ where: { id }, data: { approved } });
}
export async function allReviews() {
  return prisma.review.findMany({ include: { user: { select: { name: true, email: true } }, book: { select: { title: true } } }, orderBy: { createdAt: "desc" } });
}
export async function createContact(data) {
  const name = String(data.name || "").trim(), email = String(data.email || "").trim();
  const subject = String(data.subject || "").trim(), message = String(data.message || "").trim();
  if (name.length < 2 || name.length > 100 || !/^\S+@\S+\.\S+$/.test(email) || subject.length < 3 || subject.length > 150 || message.length < 10 || message.length > 4000) throw new HttpError(400, "Проверьте заполнение формы. Сообщение должно содержать не менее 10 символов.");
  return prisma.contactMessage.create({ data: { name, email, subject, message } });
}
export async function listContacts() { return prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" } }); }
export async function markContactRead(id) { return prisma.contactMessage.update({ where: { id }, data: { isRead: true } }); }
async function archiveReturnedLoans(where) {
  return prisma.$transaction(async tx => {
    const old = await tx.loan.findMany({
      where: { status: "RETURNED", returnedAt: { not: null, ...where } },
      include: {
        user: { select: { name: true, email: true } },
        book: { select: { title: true } }
      }
    });
    if (!old.length) return { archived: 0 };

    await tx.loanArchive.createMany({
      data: old.map(x => ({
        id: x.id,
        userName: x.user.name,
        userEmail: x.user.email,
        bookTitle: x.book.title,
        issuedAt: x.issuedAt,
        dueAt: x.dueAt,
        returnedAt: x.returnedAt
      })),
      skipDuplicates: true
    });
    await tx.loan.deleteMany({ where: { id: { in: old.map(x => x.id) } } });
    return { archived: old.length };
  });
}

// Автоматически архивируем только записи, возвращённые не менее 14 дней назад.
export async function purgeOldLoans() {
  const cutoff = new Date(Date.now() - 14 * 86400000);
  return archiveReturnedLoans({ lte: cutoff });
}

// Ручная команда администратора архивирует все возвращённые книги независимо от даты.
export async function archiveEligibleLoans() {
  return archiveReturnedLoans({});
}
export async function listLoanArchive() { return prisma.loanArchive.findMany({ orderBy: { archivedAt: "desc" } }); }
