import prisma from "../config/prisma.js";
import { HttpError } from "../utils/httpError.js";
import fs from "node:fs/promises";
import path from "node:path";

const bookInclude = { author: true, genre: true };
const publicBook = (book) => {
  if (!book) return book;
  const { ebookPath, ...safeBook } = book;
  return { ...safeBook, hasEbook: Boolean(ebookPath) };
};

export async function listBooks(search = "") {
  const normalized = String(search).trim();
  const rows = await prisma.book.findMany({
    where: normalized ? {
      OR: [
        { title: { contains: normalized, mode: "insensitive" } },
        { author: { name: { contains: normalized, mode: "insensitive" } } },
        { genre: { name: { contains: normalized, mode: "insensitive" } } },
        { isbn: { contains: normalized, mode: "insensitive" } }
      ]
    } : {},
    include: bookInclude,
    orderBy: [{ createdAt: "desc" }, { title: "asc" }]
  });
  return rows.map(publicBook);
}

export async function getBook(id) {
  const book = await prisma.book.findUnique({ where: { id }, include: bookInclude });
  if (!book) throw new HttpError(404, "Книга не найдена");
  return publicBook(book);
}

async function ensureReferences(authorId, genreId) {
  if (authorId) {
    const author = await prisma.author.findUnique({ where: { id: authorId } });
    if (!author) throw new HttpError(404, "Выбранный автор не найден");
  }
  if (genreId) {
    const genre = await prisma.genre.findUnique({ where: { id: genreId } });
    if (!genre) throw new HttpError(404, "Выбранный жанр не найден");
  }
}

export async function createBook(data) {
  await ensureReferences(data.authorId, data.genreId);
  const totalCopies = data.totalCopies ?? 1;
  const created = await prisma.book.create({
    data: {
      title: data.title,
      description: data.description,
      isbn: data.isbn?.trim() || null,
      coverUrl: data.coverUrl || null,
      publishedYear: data.publishedYear ?? null,
      totalCopies,
      availableCopies: totalCopies,
      authorId: data.authorId,
      genreId: data.genreId
    },
    include: bookInclude
  });
  return publicBook(created);
}

export async function updateBook(id, data) {
  const current = await prisma.book.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "Книга не найдена");
  await ensureReferences(data.authorId, data.genreId);

  const updateData = { ...data };
  if (Object.hasOwn(data, "isbn")) updateData.isbn = data.isbn?.trim() || null;
  if (Object.hasOwn(data, "coverUrl")) updateData.coverUrl = data.coverUrl || null;

  // Available copies are derived from total copies minus copies currently loaned.
  // The client cannot directly set inventory counts and make them inconsistent.
  if (Object.hasOwn(data, "totalCopies")) {
    const activeLoans = await prisma.loan.count({
      where: { bookId: id, status: { in: ["ACTIVE", "OVERDUE"] } }
    });
    if (data.totalCopies < activeLoans) {
      throw new HttpError(409, `Нельзя установить ${data.totalCopies} экземпляров: ${activeLoans} сейчас находятся у читателей`);
    }
    updateData.availableCopies = data.totalCopies - activeLoans;
  }

  const updated = await prisma.book.update({ where: { id }, data: updateData, include: bookInclude });
  return publicBook(updated);
}

export async function deleteBook(id) {
  const book = await prisma.book.findUnique({ where: { id } });
  if (!book) throw new HttpError(404, "Книга не найдена");
  const loanHistory = await prisma.loan.count({ where: { bookId: id } });
  if (loanHistory > 0) {
    throw new HttpError(409, "Нельзя удалить книгу с историей выдач. Сохраните её в каталоге или сначала разберите историю выдач.");
  }
  await prisma.book.delete({ where: { id } });
  return { message: "Книга удалена" };
}


export async function saveEbook(bookId, file) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) {
    await fs.unlink(file.path).catch(() => {});
    throw new HttpError(404, "Книга не найдена");
  }
  if (book.ebookPath) await fs.unlink(book.ebookPath).catch(() => {});
  return prisma.book.update({
    where: { id: bookId },
    data: { ebookPath: file.path, ebookOriginalName: path.basename(file.originalname), ebookSize: file.size, ebookUploadedAt: new Date() },
    select: { id: true, title: true, ebookOriginalName: true, ebookSize: true, ebookUploadedAt: true }
  });
}

export async function getEbook(bookId) {
  const book = await prisma.book.findUnique({ where: { id: bookId }, select: { ebookPath: true, ebookOriginalName: true } });
  if (!book) throw new HttpError(404, "Книга не найдена");
  if (!book.ebookPath) throw new HttpError(404, "Для этой книги электронный файл не загружен");
  try { await fs.access(book.ebookPath); } catch { throw new HttpError(404, "Файл книги не найден на сервере"); }
  return { path: book.ebookPath, originalName: book.ebookOriginalName || "book.pdf" };
}

export async function deleteEbook(bookId) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) throw new HttpError(404, "Книга не найдена");
  if (book.ebookPath) await fs.unlink(book.ebookPath).catch(() => {});
  await prisma.book.update({ where: { id: bookId }, data: { ebookPath: null, ebookOriginalName: null, ebookSize: null, ebookUploadedAt: null } });
  return { message: "Электронный файл удалён" };
}
