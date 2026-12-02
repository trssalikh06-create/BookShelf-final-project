import "dotenv/config";
import argon2 from "argon2";
import prisma from "../src/config/prisma.js";

async function main() {
  const passwordHash = await argon2.hash("Admin12345!", { type: argon2.argon2id });
  await prisma.user.upsert({
    where: { email: "admin@bookshelf.local" },
    update: { role: "admin" },
    create: {
      name: "Администратор BookShelf", email: "admin@bookshelf.local",
      position: "Администратор", passwordHash, role: "admin"
    }
  });

  const authorsData = [
    { name: "Фёдор Достоевский", bio: "Русский писатель, классик мировой литературы." },
    { name: "Джордж Оруэлл", bio: "Английский писатель и публицист." },
    { name: "Антуан де Сент-Экзюпери", bio: "Французский писатель и лётчик." },
    { name: "Рэй Брэдбери", bio: "Американский писатель-фантаст." }
  ];
  for (const author of authorsData) {
    await prisma.author.upsert({ where: { name: author.name }, update: { bio: author.bio }, create: author });
  }

  for (const name of ["Классика", "Антиутопия", "Фантастика", "Приключения"]) {
    await prisma.genre.upsert({ where: { name }, update: {}, create: { name } });
  }

  const books = [
    { title: "Преступление и наказание", description: "Психологический роман о нравственном выборе, ответственности и искуплении.", author: "Фёдор Достоевский", genre: "Классика", year: 1866, cover: "https://covers.openlibrary.org/b/isbn/9780140449136-L.jpg" },
    { title: "1984", description: "Знаменитая антиутопия о тотальном контроле, языке и свободе личности.", author: "Джордж Оруэлл", genre: "Антиутопия", year: 1949, cover: "https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg" },
    { title: "Маленький принц", description: "Философская сказка о дружбе, любви и ответственности.", author: "Антуан де Сент-Экзюпери", genre: "Приключения", year: 1943, cover: "https://covers.openlibrary.org/b/isbn/9780156012195-L.jpg" },
    { title: "451° по Фаренгейту", description: "Роман о мире, в котором книги запрещены, а критическое мышление становится опасным.", author: "Рэй Брэдбери", genre: "Фантастика", year: 1953, cover: "https://covers.openlibrary.org/b/isbn/9781451673319-L.jpg" }
  ];

  for (const book of books) {
    const exists = await prisma.book.findFirst({ where: { title: book.title } });
    if (exists) continue;
    const author = await prisma.author.findUniqueOrThrow({ where: { name: book.author } });
    const genre = await prisma.genre.findUniqueOrThrow({ where: { name: book.genre } });
    await prisma.book.create({
      data: {
        title: book.title, description: book.description, publishedYear: book.year,
        coverUrl: book.cover, totalCopies: 5, availableCopies: 5,
        authorId: author.id, genreId: genre.id
      }
    });
  }
  console.log("Начальные данные добавлены. Администратор: admin@bookshelf.local / Admin12345!");
}

main().catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
