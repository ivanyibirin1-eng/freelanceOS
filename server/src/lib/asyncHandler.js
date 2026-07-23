// Envuelve un handler async para que sus errores lleguen al middleware de
// errores de Express (Express 4 no los captura por sí solo).
export function h(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
