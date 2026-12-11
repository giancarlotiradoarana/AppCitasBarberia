# AppCitasBarberia

Web de reservas para la **Barbería Wendeadpool** (Pueblo Nuevo). El cliente elige barbero, servicio, día y hora, y envía la reserva al WhatsApp del negocio. Después de la cita puede calificar su visita. Incluye un panel de administración para gestionar barberos, servicios, precios, horario, colores, reservas, opiniones y reportes.

- **Frontend:** HTML, CSS y JavaScript sin frameworks, con [GSAP](https://gsap.com) para las animaciones.
- **Servidor:** funciones de [Vercel](https://vercel.com) en `/api`.
- **Base de datos y fotos:** [Supabase](https://supabase.com) (Postgres + Storage).

Publicada en **https://citaswendeadpool.vercel.app** · Admin en **/admin**.

---

## Flujo de reserva

| Paso | Pantalla | Qué hace |
|---|---|---|
| — | Portada | Logo y "BARBERIA WENDEADPOOL" animados. Pasa sola a la siguiente pantalla. |
| — | Elige tu barbero | Foto, nombre, cargo y **calificación promedio** (★ 4,8 · 32 opiniones). Se cambia con los números o deslizando en el celular. |
| — | ¡Vamos con …! | Transición con el nombre del barbero elegido. |
| 2/4 | Elige tu servicio | Servicios del barbero agrupados por categoría, con precio, duración y foto. |
| 3/4 | ¿Cuándo vienes? | Días por semana (flechas `<` `>`) y horas libres por turno (Mañana, Tarde, Noche). |
| 4/4 | Revisa tu cita | Resumen, nombre y WhatsApp del cliente (validados). Guarda la reserva y abre WhatsApp con el mensaje listo. |

Reglas de las horas:

- Una hora sale **OCUPADO** si el barbero ya tiene una reserva que se cruza con ella (pendiente o confirmada). Cancelar la libera.
- Las horas que ya pasaron no se pueden elegir. Al tocarlas aparece "Las 8:00 a. m. ya pasaron. La próxima hora libre es…".
- Antes de guardar, la **base de datos revisa otra vez** la hora: si dos clientes confirman la misma a la vez, solo entra uno.

Otros detalles:

- Desde el paso 2, cada pantalla tiene flecha para volver sin perder lo elegido.
- El nombre del cliente solo acepta letras (sin números, símbolos ni nombres de prueba) y el celular debe ser de Perú (9 dígitos que empiezan con 9).
- El mensaje de WhatsApp lleva emojis en el celular y texto en negrita en PC, porque WhatsApp de escritorio daña los emojis.

## Calificaciones

1. Cuando una cita ya pasó, en **Admin → Reservas** aparece **"⭐ Pedir calificación"**.
2. Al pulsarlo se abre el WhatsApp del cliente con un mensaje y un **enlace único** de esa cita: `/calificar/?c=<código>`.
3. El cliente elige de 1 a 5 estrellas, una carita opcional (😞 😐 🙂 😄 🤩) y puede dejar un comentario.
4. La opinión aparece en **Admin → Opiniones** y en el dashboard. El promedio de cada barbero se muestra en la web de reservas.

Reglas (las aplica la base de datos):

- Cada cita se califica **una sola vez**, y solo después de su hora. Las canceladas no se pueden calificar.
- El código del enlace es aleatorio y no se puede adivinar. La página de calificación no muestra el WhatsApp del cliente, solo su primer nombre.
- La web pública solo recibe el **promedio y la cantidad** por barbero. Los comentarios y los nombres de quienes opinaron solo los ve el admin.
- Si un barbero se desactiva, su promedio deja de mostrarse.

## Panel de administración (`/admin`)

| Sección | Para qué sirve |
|---|---|
| Dashboard | Citas de hoy, próxima cita, caja del día, indicadores de 7 días, agenda por barbero, servicios más pedidos y calificación promedio. |
| Reservas | Confirmar (abre el WhatsApp del cliente con la confirmación), reenviar, pedir calificación, cancelar o eliminar. |
| Reportes | Filtra por periodo, barbero y estado. Descarga en **PDF** y **Excel**. |
| Opiniones | Promedio, distribución de estrellas, promedio por barbero y comentarios. Filtra por barbero o por "3 o menos". |
| Empleados | Barberos con foto, rol, estado y servicios que ofrece cada uno. |
| Roles | Define qué roles atienden citas. |
| Servicios y precios | Categorías y servicios con precio (o rango), duración, foto y texto. |
| Horario | Días de atención, turnos, intervalo entre horas y días visibles. |
| Apariencia | Colores de la web y de los botones, con vista previa. |
| Negocio | Nombre, subtítulo, WhatsApp del negocio y moneda. |

- **Avisos:** cada acción muestra "Guardando…" y luego un aviso verde cuando la base de datos lo confirma, o uno rojo si falla.
- **Reservas nuevas:** el admin revisa cada 20 segundos si entraron reservas desde cualquier teléfono.
- **Alertas:** con "Activar alertas", cada reserva nueva hace sonar `src/audio/audio.mp3` y muestra una notificación del sistema (el admin debe estar abierto).
- **Inicio de sesión:** la contraseña se valida en el servidor. La sesión dura 8 horas y se borra al cerrar la pestaña.

---

## Estructura del proyecto

```
├── index.html               Web de reservas
├── admin/index.html         Panel de administración
├── calificar/index.html     Página donde el cliente califica su visita
├── api/                     Funciones de Vercel (servidor)
│   ├── login.js             POST /api/login: valida la contraseña del admin
│   ├── session.js           GET  /api/session: revisa si la sesión sigue vigente
│   ├── public.js            GET  catálogo + horas ocupadas + promedios · POST crear reserva
│   ├── review.js            GET  datos de la cita a calificar · POST guardar calificación
│   ├── admin.js             Todo lo del admin (requiere sesión): datos, guardar, fotos
│   └── _lib/                Código compartido (no se publica como ruta)
│       ├── auth.js          Firma y verificación de sesiones
│       ├── supabase.js      Llamadas a Supabase con la clave privada
│       └── mapping.js       Traduce columnas de la BD a los objetos de la web
├── src/
│   ├── css/                 Estilos por pantalla y del admin
│   ├── js/
│   │   ├── main.js          Navegación entre pantallas de la reserva
│   │   ├── core/            Datos, horarios, validaciones y mensajes (sin interfaz)
│   │   ├── pages/           Un archivo por pantalla (reserva y calificación)
│   │   └── admin/           Secciones del panel
│   ├── audio/audio.mp3      Sonido de las alertas
│   └── icon/                Logo, ícono de la pestaña y de la app
├── supabase/                Scripts SQL (NO se suben a GitHub, ver más abajo)
├── sw.js                    Service worker (notificaciones)
├── manifest.webmanifest     Datos para instalar la web como app
├── vercel.json              Cabeceras de caché
└── .env.example             Plantilla de variables de entorno
```

Piezas clave:

- `src/js/core/storage.js`: único lugar que lee y escribe datos. Carga todo una vez desde `/api`, lo deja en memoria y envía al servidor solo lo que cambia. Si no hay servidor (por ejemplo con `npx serve`), usa `localStorage`.
- `src/js/core/schedule.js`: días, horas libres y formatos de fecha.
- `src/js/core/validate.js`: validación del nombre y del celular.
- `src/js/core/messages.js`: textos de WhatsApp (reserva, confirmación y pedido de calificación).

---

## Base de datos (Supabase)

### Tablas

| Tabla | Contenido |
|---|---|
| `app_settings` | Nombre, subtítulo, WhatsApp, moneda, colores y horario (una sola fila). |
| `roles` | Roles; `is_barber` indica cuáles atienden citas. |
| `employees` | Barberos: foto, cargo, activo y servicios que ofrece. |
| `categories` | Categorías de servicios. |
| `services` | Servicios: precio (o rango), duración, foto. |
| `appointments` | Citas, con copia del barbero, servicio y precio, y el código para calificar. |
| `reviews` | Calificaciones: estrellas, carita y comentario (una por cita). |

Las fotos se guardan en el bucket público **`fotos`** de Supabase Storage.

### Seguridad

- Todas las tablas tienen **RLS** activado. Con la clave pública solo se puede **leer** el catálogo (ajustes, roles, barberos activos, categorías y servicios).
- Las citas y opiniones **no se pueden leer** con la clave pública. La web solo usa estas funciones de la base de datos:

| Función | Para qué |
|---|---|
| `get_busy_slots(desde, hasta)` | Horas ocupadas (barbero, día, hora y duración), sin datos del cliente. |
| `create_booking(...)` | Crea la reserva. Toma precio y duración de la BD y rechaza horas cruzadas, pasadas o a más de 60 días. |
| `get_review_target(código)` | Datos de la cita a calificar, sin el WhatsApp. |
| `submit_review(código, ...)` | Guarda la calificación (una por cita, solo después de la hora). |
| `get_barber_ratings()` | Promedio y cantidad de opiniones por barbero activo. |

- Lo que hace el admin pasa por `/api/admin`, que valida la sesión y usa la **clave privada** de Supabase. Esa clave nunca llega al navegador.
- Una restricción de la tabla `appointments` impide que un barbero tenga dos citas que se crucen, aunque lleguen al mismo tiempo.

### Instalación (una sola vez)

Los scripts están en la carpeta `supabase/`, que **no se sube a GitHub** (está en `.gitignore`). Se ejecutan en **Supabase → SQL Editor → New query**: pega el archivo completo y pulsa **Run**. Todos se pueden ejecutar más de una vez sin borrar datos.

| Orden | Archivo | Qué hace |
|---|---|---|
| 1 | `schema.sql` | Tablas, permisos, funciones de reserva y bucket de fotos. |
| 2 | `seed.sql` | Datos de ejemplo: barberos, categorías, servicios, roles y horario. |
| 3 | `reviews.sql` | Tabla de calificaciones, códigos por cita y sus funciones. |
| 4 | `ratings.sql` | Promedio por barbero para la web de reservas. |

Para revisar que quedó bien, ejecuta:

```sql
select 'servicios' as tabla, count(*) from services
union all select 'barberos', count(*) from employees
union all select 'categorías', count(*) from categories
union all select 'roles', count(*) from roles
union all select 'ajustes', count(*) from app_settings
union all select 'citas', count(*) from appointments;
```

Si falta `reviews.sql` o `ratings.sql`, la web y el admin siguen funcionando, pero sin calificaciones ni promedios.

---

## Variables de entorno

Ninguna clave va en el código. Se configuran en **Vercel → proyecto → Environment Variables** (menú de la izquierda) y, para trabajar en tu PC, en un archivo `.env.local` (no se sube a GitHub; ver `.env.example`).

| Variable | Quién la crea | Para qué |
|---|---|---|
| `ADMIN_PASSWORD` | Tú | Contraseña del admin. Se valida en el servidor y nunca llega al navegador. |
| `ADMIN_SESSION_SECRET` | Tú | Texto largo y aleatorio para firmar la sesión del admin. |
| `SUPABASE_URL` | Integración de Supabase | Dirección del proyecto de Supabase. |
| `SUPABASE_PUBLISHABLE_KEY` | Integración de Supabase | Clave pública de Supabase. |
| `SUPABASE_SECRET_KEY` | Tú (desde Supabase) | Clave **privada** de Supabase. Solo la usan las funciones de `/api`. |

Las variables `POSTGRES_*` y `NEXT_PUBLIC_*` que crea la integración no se usan, pero no molestan. El código también acepta `SUPABASE_SERVICE_ROLE_KEY` como alternativa a `SUPABASE_SECRET_KEY`.

**Reglas importantes:**

- `SUPABASE_SECRET_KEY` da acceso total a la base de datos. No la pegues en el código, en el chat ni en GitHub, y **nunca** le pongas el prefijo `NEXT_PUBLIC_`. Si se filtra, bórrala en **Supabase → Project Settings → API Keys** y crea otra.
- Las variables nuevas o cambiadas solo se aplican en un **despliegue nuevo** (Deployments → ⋯ → Redeploy).

Para generar `ADMIN_SESSION_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Para obtener `SUPABASE_SECRET_KEY`: **Supabase → Project Settings → API Keys → Secret keys** (empieza con `sb_secret_`).

---

## Ejecutar en tu PC

Requisito: [Node.js](https://nodejs.org) 18 o superior.

**Solo ver las pantallas** (usa datos de ejemplo del navegador; el admin no deja entrar):

```bash
npx serve . -l 3000
```

**Todo, con las funciones de Vercel y la base de datos:**

```bash
cp .env.example .env.local   # completa las variables de la tabla de arriba
npx vercel dev
```

`vercel dev` pide iniciar sesión en tu cuenta de Vercel la primera vez. Con `npx vercel env pull .env.local` puedes descargar las variables de Vercel en lugar de escribirlas.

- Web: http://localhost:3000
- Admin: http://localhost:3000/admin

No abras `index.html` con doble clic: el navegador bloquea los módulos de JavaScript y solo se ve el fondo.

---

## Publicar en Vercel

1. En [vercel.com](https://vercel.com), **Add New → Project** e importa este repositorio. **Framework Preset:** Other.
2. En **Storage → Create Database → Supabase** crea la base de datos y conéctala al proyecto.
3. Ejecuta los scripts de `supabase/` en orden (ver [Instalación](#instalación-una-sola-vez)).
4. Agrega `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` y `SUPABASE_SECRET_KEY` en **Environment Variables**.
5. Despliega. Cada `git push` a `main` publica una versión nueva automáticamente.

Después, entra a `/admin` → **Negocio** y carga el **WhatsApp del negocio**. Luego carga los barberos con sus fotos y revisa los servicios.

### Si algo falla

| Síntoma | Causa probable |
|---|---|
| El admin dice "No se pudo conectar con el servidor" | Estás usando `npx serve` en lugar de Vercel. |
| "Falta configurar en Vercel: …" | Falta esa variable o no se redesplegó después de agregarla. |
| "Base de datos: Invalid API key" | `SUPABASE_SECRET_KEY` está mal copiada o es de otro proyecto. |
| Aviso rojo "No se pudo guardar" en el admin | Falta un script SQL o hay un problema con la clave privada. |
| No aparece "Pedir calificación" | Falta ejecutar `reviews.sql`, o la cita aún no pasó (míralas en "Todas"). |
| No aparece el promedio en "Elige tu barbero" | Falta `ratings.sql`, o el barbero todavía no tiene opiniones. |

---

## Pendientes

- **Notificaciones push** al teléfono del dueño con cada reserva, aunque el admin esté cerrado (el service worker ya está listo).
- **Fotos con licencia.** Algunas fotos de ejemplo de los servicios vienen de Freepik Premium, Unsplash+, Pinterest y Bing, y no tienen licencia de uso comercial. Reemplázalas por fotos propias desde **Servicios y precios**.

## Créditos

- Fotos de ejemplo de [Unsplash](https://unsplash.com) y [Pexels](https://www.pexels.com) (uso libre).
- Animaciones con [GSAP](https://gsap.com).
- Reportes con [jsPDF](https://github.com/parallax/jsPDF), [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable) y [SheetJS](https://sheetjs.com).
- Fuente [Kanit](https://fonts.google.com/specimen/Kanit) de Google Fonts.
