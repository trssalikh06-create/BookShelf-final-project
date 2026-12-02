import { HttpError } from "../utils/httpError.js";

export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({ body: req.body ?? {}, params: req.params, query: req.query });
  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join("; ");
    return next(new HttpError(400, message));
  }

  // Controllers receive normalized/coerced values, not the original raw JSON.
  req.body = result.data.body;
  next();
};
