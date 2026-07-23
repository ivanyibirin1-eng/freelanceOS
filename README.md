# FreelanceOS

Plataforma para registrar horas y facturarlas, con **dos modos que conviven**:

1. **Registro manual** — el freelance apunta las horas trabajadas por proyecto y genera facturas (el MVP original, `freelanceos-requerimientos.md.pdf`).
2. **Cobro por uso automático** — un script de rastreo incrustado en tu propia web app (SaaS) mide el tiempo de uso activo de cada usuario vía *heartbeats* y lo convierte en horas facturables, sin que ingreses nada a mano.

## Stack

- **Backend (`server/`):** Node.js + Express + [`pg`](https://node-postgres.com/) contra **Postgres (Supabase)**. Multi-cuenta real: todo aislado por `account_id`, resuelto por el JWT de Supabase Auth.
- **Frontend (`client/`):** React + Vite + Tailwind CSS + `@supabase/supabase-js` para el login.
- **App demo (`demo/`):** un "SaaS de prueba" independiente (login propio + juego 2D, con su propio `node:sqlite` desechable) que envía heartbeats reales al backend para validar el pipeline de cobro por uso.
- **Requisito:** Node.js **22.5 o superior**. Un proyecto de **Supabase** (Postgres + Auth).

## Instalación

```bash
cd server && npm install
cd ../client && npm install
cd ../demo && npm install
```

Copia `server/.env.example` → `server/.env` y `client/.env.example` → `client/.env`, y rellena las credenciales de tu proyecto de Supabase (connection string del **Transaction pooler**, URL del proyecto, publishable key).

## Ejecutar en desarrollo

Tres procesos (tres terminales):

```bash
# Terminal 1 — API de FreelanceOS (puerto 4000)
cd server && npm run dev

# Terminal 2 — panel del freelance (puerto 5173)
cd client && npm run dev

# Terminal 3 — app demo / SaaS de prueba (puerto 4100)
cd demo && npm run dev
```

Al arrancar, la primera vez crea sola en tu Supabase todas las tablas necesarias.

- Panel del freelance: `http://localhost:5173`
- App demo (juego): `http://localhost:4100`

### Probar el cobro por uso de punta a punta

1. Abre el panel → **Ajustes** → copia la **API key de rastreo**.
2. Abre la app demo (`http://localhost:4100`), pega la API key, y **crea una cuenta** (login del "SaaS").
3. Juega un rato (flecha ↑ para saltar). El contador de "tiempo de uso facturable" corre mientras la pestaña tiene foco y hay actividad; se pausa si cambias de pestaña o te quedas inactivo.
4. En el panel → **Sesiones de uso** verás la sesión en vivo con su tiempo y monto. El cliente se **auto-creó** solo (con la tarifa por defecto de Ajustes) la primera vez que llegó un heartbeat de ese correo.
5. Para facturar: la sesión se cierra sola tras 8 min de inactividad (o al cerrar la pestaña) y su uso se convierte en horas. Desde el cliente, **Generar factura** (recuerda: se cobra en bloques de media hora al más cercano, así que necesitas ~15 min de uso acumulado para que redondee a media hora facturable).

## Compilar para uso normal (no desarrollo)

```bash
cd client && npm run build
cd ../server && npm start
```

Sirve el resultado de `client/dist` con cualquier servidor estático, o abre `client/dist/index.html` apuntando el `fetch` a la API en producción según tu preferencia. Para uso local diario, `npm run dev` en ambas carpetas es suficiente.

## Decisiones de diseño registradas

Estas son las decisiones abiertas del documento de requerimientos (sección 10), ya resueltas:

| # | Decisión | Elegido |
|---|---|---|
| D1 | Redondeo | Por línea (ya implícito en las reglas C2/C3 del documento) |
| D2 | Número de factura | Prefijo de año + correlativo **continuo**, nunca se reinicia (ej. `2026-0001`, `2026-0002`, ..., `2027-0088`) |
| D3 | Agrupación de líneas | Por descripción idéntica por defecto; el usuario puede pedir detalle completo |
| D4 | Impuesto | Configuración global por defecto (Ajustes), editable por factura individual |
| D5 | Vencimiento por defecto | 30 días desde la emisión, editable mientras la factura esté en borrador |
| D6 | Registros duplicados | Se **bloquea** (no solo advierte) si coincide proyecto + fecha + duración, sin importar la descripción |

Moneda: USD, almacenada internamente en centavos (regla C1). Idioma de interfaz: español.

## Reglas del cobro por uso automático

Decisiones acordadas para el modo de rastreo automático:

| Tema | Regla |
|---|---|
| Qué se mide | Sesión activa vía *heartbeat* desde tu web app (script de rastreo). |
| Foco | Solo cuenta mientras la pestaña tiene el **foco**; si el usuario cambia de pestaña, se pausa. |
| Inactividad | Sin clics/teclas por más de 60 s → se pausa aunque la pestaña siga enfocada. |
| Intervalo / corte | Heartbeat cada 15 s; una sesión sin heartbeats por **8 min** se cierra (el tiempo corta en el último heartbeat). |
| Sin doble cobro | Todas las pestañas/dispositivos del mismo cliente comparten **una sola sesión**: el tiempo nunca se cuenta dos veces. |
| Redondeo | El uso total se factura en **bloques de media hora, al más cercano** (menos de ~15 min no alcanza el mínimo facturable). |
| Identidad del cliente | Automática por correo: el primer heartbeat de un correo desconocido **auto-crea** el cliente (con la tarifa por defecto de la cuenta) y un proyecto "Uso de la app". |
| Coexistencia | Manual y automático conviven por proyecto (`tracking_mode`); automático es el default. |

Facturación **manual** (tú decides cuándo generar la factura); no hay facturación recurrente automática.

### Integrar el rastreo en tu propia web app

El heartbeat es una simple llamada HTTP desde el navegador de tu usuario:

```js
await fetch('https://TU-BACKEND/api/track/heartbeat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ api_key: 'fos_live_...', email: usuarioLogueado.email }),
});
```

Llámalo cada ~15 s mientras la pestaña tenga foco y haya actividad. Al cerrar la pestaña, usa `navigator.sendBeacon('.../api/track/end', ...)`. La app demo (`demo/public/app.js`) es una implementación de referencia completa de estas reglas.

## Estructura

```
server/
  src/
    db/           esquema SQLite (multi-cuenta) y conexión + cuenta de dev
    lib/          lógica de negocio (dinero, facturación, sesiones/heartbeat, auth)
    routes/       endpoints REST (panel + ingesta de heartbeats en /api/track)
    app.js        punto de entrada
client/
  src/
    pages/        pantallas (resumen, clientes, sesiones de uso, facturas, ajustes...)
    components/   layout, modal, badges, etc.
    lib/          cliente HTTP y helpers de formato
demo/
  server.js       mini-backend del SaaS de prueba (login propio, node:sqlite)
  public/         juego 2D + contador de uso + envío de heartbeats
```

## Despliegue a producción

**Ya está desplegado y verificado de punta a punta (registro → login → cliente → proyecto → horas → factura → emitir), sin errores.**

- Panel (Vercel): https://freelance-os-eight.vercel.app
- API (Railway): https://freelanceos-production-df25.up.railway.app
- Base de datos / Auth: Supabase, proyecto `freelanceos`

Lo que sigue documentado abajo es la receta completa por si necesitas replicarlo (otro entorno, otra cuenta, etc.).

### Base de datos y Auth — Supabase (ya conectado y probado)

Ya está resuelto: el esquema se crea solo contra tu Supabase al arrancar el backend, y el login usa Supabase Auth. Dos notas importantes de esta configuración:

- **Usa el "Transaction pooler" (puerto 6543), no el Session pooler ni la conexión directa.** El Session pooler (5432) puede ser bloqueado por ciertos ISP/redes, y la conexión directa requiere IPv6 (no todas las redes lo tienen). El transaction pooler funciona en ambos casos.
- En **Authentication → Sign In / Providers → Email**, si quieres que el registro entre sin confirmar correo (recomendado mientras pruebas), busca la sección de configuración de registro de usuarios y desactiva la confirmación por correo.

### Backend — Railway

1. Crea cuenta en [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo** (o `railway up` desde la CLI apuntando a la carpeta `server/`).
2. Si despliegas desde el monorepo completo, en **Settings → Root Directory** de ese servicio, pon `server`.
3. En **Variables**, agrega las de `server/.env.example`: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `ALLOW_DEV_ACCOUNT=false`, y `ALLOWED_ORIGIN` (con la URL de Vercel, una vez la tengas).
4. Railway detecta el `npm start` solo (usa Nixpacks). Te da una URL pública tipo `https://tu-servicio.up.railway.app`.

> **Troubleshooting:** si el deploy queda en estado "Crashed" con un error de Postgres tipo `database "..." does not exist`, revisa que `DATABASE_URL` se haya pegado completa — es fácil que se corte el último carácter (el `s` final de `/postgres`) al copiar/pegar en el campo de Railway.

### Frontend — Vercel

1. Crea cuenta en [vercel.com](https://vercel.com) → **Add New → Project** → importa el repo, con **Root Directory** = `client`.
2. En **Environment Variables**, agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (Vite las incrusta en el build, deben existir antes de compilar).
3. Edita `client/vercel.json` y reemplaza `TU-BACKEND.up.railway.app` por la URL real que te dio Railway, antes de desplegar (o después, y vuelve a desplegar).
4. Deploy. Vercel te da la URL pública del panel.
5. Vuelve a Railway y actualiza `ALLOWED_ORIGIN` con esa URL de Vercel.

### Integrar el rastreo en tu producto real

Una vez desplegado, cambia la URL del backend en tu script de rastreo (ver sección de arriba) de `http://localhost:4000` a la URL de Railway.

## Cobertura de los casos borde (sección 7 del documento)

Los 10 casos borde (E1–E10) están cubiertos por validaciones explícitas en el backend (nunca solo en la interfaz), y fueron verificados manualmente contra la API antes de la entrega. Ver `server/src/lib/invoicing.js`, `server/src/routes/timeEntries.js` y `server/src/routes/clients.js` para el detalle de cada regla.
