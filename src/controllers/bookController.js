import * as service from "../services/bookService.js";
export const list = async (req, res) => res.json(await service.listBooks(req.query.search || ""));
export const get = async (req, res) => res.json(await service.getBook(req.params.id));
export const create = async (req, res) => res.status(201).json(await service.createBook(req.body));
export const update = async (req, res) => res.json(await service.updateBook(req.params.id, req.body));
export const remove = async (req, res) => res.json(await service.deleteBook(req.params.id));
export const uploadEbook = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Выберите PDF-файл" });
  res.status(201).json(await service.saveEbook(req.params.id, req.file));
};
export const readEbook = async (req, res) => {
  const ebook = await service.getEbook(req.params.id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(ebook.originalName)}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(ebook.path);
};
export const downloadEbook = async (req, res) => {
  const ebook = await service.getEbook(req.params.id);
  res.download(ebook.path, ebook.originalName);
};
export const deleteEbook = async (req, res) => res.json(await service.deleteEbook(req.params.id));
