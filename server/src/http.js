/** Small HTTP helpers shared by every route. */

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, message, details);
export const unauthorized = (message = 'ავტორიზაცია საჭიროა') => new HttpError(401, message);
export const forbidden = (message = 'უფლება არ გაქვთ') => new HttpError(403, message);
export const notFound = (message = 'ვერ მოიძებნა') => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);

/** Wrap an async handler so rejected promises reach the error middleware. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Validate input with a zod schema and throw a 400 with field errors. */
export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = issue.message;
    }
    throw badRequest('შემოყვანილი მონაცემები არასწორია', fields);
  }
  return result.data;
}

export function pagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit, 10) || 25));
  return { page, limit, offset: (page - 1) * limit };
}

export function nowIso() {
  return new Date().toISOString();
}
