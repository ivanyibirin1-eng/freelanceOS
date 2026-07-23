export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function notFound(entity) {
  return new AppError(`${entity} no existe.`, 404);
}
