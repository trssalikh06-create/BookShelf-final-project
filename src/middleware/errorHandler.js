import { Prisma } from "@prisma/client";

export function notFound(req, res, next) {
  res.status(404).json({ error: "Маршрут не найден" });
}

export function errorHandler(error, req, res, next) {
  let status = error.status || 500;
  let message = error.message || "Внутренняя ошибка сервера";

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      status = 409;
      message = "Запись с такими уникальными данными уже существует";
    } else if (error.code === "P2034") {
      status = 409;
      message = "Конфликт параллельных операций. Повторите запрос.";
    } else if (error.code === "P2025") {
      status = 404;
      message = "Запись не найдена";
    } else if (error.code === "P2003") {
      status = 409;
      message = "Невозможно выполнить операцию: запись связана с другими данными";
    }
  }

  if (error?.code === "LIMIT_FILE_SIZE") {
    status = 413;
    message = "PDF слишком большой. Максимальный размер — 30 МБ.";
  }
  if (error?.name === "MulterError" && status === 500) {
    status = 400;
    message = "Не удалось обработать загруженный файл.";
  }
  if (status >= 500) console.error(error);
  res.status(status).json({ error: message });
}
