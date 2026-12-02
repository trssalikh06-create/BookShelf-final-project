import "dotenv/config";
import app from "./app.js";
import prisma from "./config/prisma.js";
import { purgeOldLoans } from "./services/communityService.js";

const port = process.env.PORT || 3000;
if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("Проверьте DATABASE_URL и JWT_SECRET в .env (JWT_SECRET должен быть не короче 32 символов).");
  process.exit(1);
}

const server = app.listen(port, () => console.log(`BookShelf запущен: http://localhost:${port}`));
// Автоматический перенос возвращённых книг старше 14 дней в архив.
const cleanupTimer = setInterval(() => purgeOldLoans().catch(error => console.error("Ошибка архивации истории выдач:", error)), 60 * 60 * 1000);
cleanupTimer.unref();
purgeOldLoans().catch(error => console.error("Ошибка первичной архивации истории выдач:", error));

async function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
