import { z } from "zod";

const emptyParams = z.object({});
const emptyQuery = z.object({});

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Имя должно содержать минимум 2 символа").max(80),
    email: z.email("Некорректный email"),
    password: z.string().min(8, "Пароль должен содержать минимум 8 символов").max(100),
    position: z.string().trim().max(60).optional()
  }),
  params: emptyParams,
  query: emptyQuery
});

export const loginSchema = z.object({
  body: z.object({ email: z.email(), password: z.string().min(1) }),
  params: emptyParams,
  query: emptyQuery
});

const bookFields = {
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(10000),
  isbn: z.string().trim().max(30).optional().nullable(),
  coverUrl: z.union([z.url(), z.literal("")]).optional().nullable(),
  publishedYear: z.coerce.number().int().min(0).max(2100).optional().nullable(),
  totalCopies: z.coerce.number().int().min(1).max(100000).optional(),
  authorId: z.string().min(1),
  genreId: z.string().min(1)
};

export const bookCreateSchema = z.object({
  body: z.object({
    title: bookFields.title,
    description: bookFields.description,
    isbn: bookFields.isbn,
    coverUrl: bookFields.coverUrl,
    publishedYear: bookFields.publishedYear,
    totalCopies: bookFields.totalCopies,
    authorId: bookFields.authorId,
    genreId: bookFields.genreId
  }),
  params: emptyParams,
  query: emptyQuery
});

export const bookUpdateSchema = z.object({
  body: z.object(bookFields).partial().refine((value) => Object.keys(value).length > 0, "Передайте хотя бы одно поле"),
  params: z.object({ id: z.string().min(1) }),
  query: emptyQuery
});

export const idSchema = z.object({ body: z.object({}), params: z.object({ id: z.string().min(1) }), query: emptyQuery });

export const authorCreateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(120), bio: z.string().trim().max(3000).optional().nullable() }),
  params: emptyParams,
  query: emptyQuery
});
export const authorUpdateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(120).optional(), bio: z.string().trim().max(3000).optional().nullable() })
    .refine((value) => Object.keys(value).length > 0, "Передайте хотя бы одно поле"),
  params: z.object({ id: z.string().min(1) }),
  query: emptyQuery
});
export const genreCreateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(80) }),
  params: emptyParams,
  query: emptyQuery
});
export const genreUpdateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(80) }).refine((value) => Object.keys(value).length > 0),
  params: z.object({ id: z.string().min(1) }),
  query: emptyQuery
});
export const createLoanSchema = z.object({
  body: z.object({ bookId: z.string().min(1) }),
  params: emptyParams,
  query: emptyQuery
});
export const changeRoleSchema = z.object({
  body: z.object({ role: z.enum(["user", "admin"]) }),
  params: z.object({ id: z.string().min(1) }),
  query: emptyQuery
});
