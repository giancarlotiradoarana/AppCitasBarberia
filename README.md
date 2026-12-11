# AppCitasBarberia

Web de reservas para la **Barbería Wendeadpool** (Pueblo Nuevo). El cliente elige barbero, servicio, día y hora, y envía la reserva al WhatsApp del negocio. Incluye un panel de administración para gestionar barberos, servicios, precios, horario, colores, reservas y reportes.

Hecha con HTML, CSS y JavaScript sin frameworks, con [GSAP](https://gsap.com) para las animaciones. Se publica en [Vercel](https://vercel.com).

> **Estado actual:** los datos (barberos, servicios, reservas, colores) se guardan en el navegador (`localStorage`). Funciona para probar, pero cada dispositivo ve sus propios datos. El siguiente paso es conectar una base de datos (ver [Pendientes](#pendientes)).

---

## Flujo de reserva

| Paso | Pantalla | Qué hace |
|---|---|---|
| — | Portada | Logo animado "BARBERIA WENDEADPOOL". Pasa sola a la siguiente pantalla. |
| — | Elige tu barbero | Foto y nombre de cada barbero. Se cambia con los números o deslizando en el celular. |
| — | ¡Vamos con …! | Transición con el nombre del barbero elegido. |
| 2/4 | Elige tu servicio | Servicios del barbero, agrupados por categoría, con precio, duración y foto. |
| 3/4 | ¿Cuándo vienes? | Días por semana (flechas `<` `>`) y horas libres por turno. Las horas ocupadas dicen **OCUPADO**. |
| 4/4 | Revisa tu cita | Resumen, nombre y WhatsApp del cliente (validados). Abre WhatsApp con la reserva lista para enviar. |

- Cada pantalla desde el paso 2 tiene flecha para volver sin perder lo elegido.
- Las horas que ya pasaron o que choquen con otra cita del barbero no se pueden elegir.
- El mensaje de WhatsApp lleva emojis en el celular y texto en negrita en PC, porque WhatsApp de escritorio daña los emojis.

## Panel de administración (`/admin`)

| Sección | Para qué sirve |
|---|---|
| Dashboard | Citas de hoy, próxima cita, caja del día, indicadores de 7 días, agenda por barbero y servicios más pedidos. |
| Reservas | Confirmar (abre el WhatsApp del cliente con la confirmación), reenviar o cancelar. Cancelar libera la hora. |
| Reportes | Filtra por periodo, barbero y estado. Descarga en **PDF** y **Excel**. |
| Empleados | Barberos con foto, rol, estado y servicios que ofrece cada uno. |
| Roles | Define qué roles atienden citas. |
| Servicios y precios | Categorías y servicios con precio (o rango), duración, foto y texto. |
| Horario | Días de atención, turnos, intervalo entre horas y días visibles. |
| Apariencia | Colores de la web y de los botones, con vista previa. |
| Negocio | Nombre, subtítulo, WhatsApp del negocio y moneda. |

También tiene **alertas de reservas nuevas**: suena `src/audio/audio.mp3` y aparece una notificación del sistema. Hoy solo detecta reservas hechas en el mismo navegador.

---

## Estructura del proyecto

```
├── index.html              Web de reservas
├── admin/index.html        Panel de administración
├── api/                    Funciones de Vercel (servidor)
│   ├── login.js            POST /api/login: valida la contraseña del admin
│   ├── session.js          GET /api/session: revisa si la sesión sigue vigente
│   └── _lib/auth.js        Firma y verificación de sesiones (no se publica como ruta)
├── src/
│   ├── css/                Estilos por pantalla y del admin
│   ├── js/
│   │   ├── main.js         Navegación entre pantallas de la reserva
│   │   ├── core/           Datos, horarios, validaciones y mensajes (sin interfaz)
│   │   ├── pages/          Una archivo por pantalla de la reserva
│   │   └── admin/          Secciones del panel
│   ├── audio/audio.mp3     Sonido de las alertas
│   └── icon/               Ícono de la pestaña y de la app
├── sw.js                   Service worker (notificaciones)
├── manifest.webmanifest    Datos para instalar la web como app
├── vercel.json             Cabeceras de caché
└── .env.example            Plantilla de variables de entorno
```

Las piezas más importantes:

- `src/js/core/storage.js`: único lugar que lee y escribe los datos. Para pasar a una base de datos solo hay que reemplazar `load()` y `save()`.
- `src/js/core/schedule.js`: cálculo de días, horas libres y formatos de fecha.
- `src/js/core/validate.js`: validación del nombre y del celular (Perú, 9 dígitos que empiezan con 9).
- `src/js/core/messages.js`: textos de WhatsApp y enlace `api.whatsapp.com/send`.

---

## Variables de entorno

Ninguna clave va en el código. Se configuran en **Vercel → Project → Settings → Environment Variables** y, para trabajar en tu PC, en un archivo `.env.local` (no se sube a GitHub; ver `.env.example`).

| Variable | Para qué |
|---|---|
| `ADMIN_PASSWORD` | Contraseña para entrar al admin. Se valida en el servidor y nunca llega al navegador. |
| `ADMIN_SESSION_SECRET` | Texto largo y aleatorio para firmar la sesión del admin (dura 8 horas). |

Para generar `ADMIN_SESSION_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Para cambiar la contraseña del admin, edita `ADMIN_PASSWORD` en Vercel y vuelve a desplegar.

---

## Ejecutar en tu PC

Requisito: [Node.js](https://nodejs.org) 18 o superior.

**Solo la web de reservas** (el admin no deja entrar, porque el login usa el servidor):

```bash
npx serve . -l 3000
```

**Web y admin, con las funciones de Vercel:**

```bash
cp .env.example .env.local   # completa ADMIN_PASSWORD y ADMIN_SESSION_SECRET
npx vercel dev
```

`vercel dev` pide iniciar sesión en tu cuenta de Vercel la primera vez.

- Web: http://localhost:3000
- Admin: http://localhost:3000/admin

No abras `index.html` con doble clic: el navegador bloquea los módulos de JavaScript y solo se ve el fondo.

---

## Publicar en Vercel

1. En [vercel.com](https://vercel.com), **Add New → Project** e importa este repositorio.
2. En **Framework Preset** deja **Other**.
3. Agrega `ADMIN_PASSWORD` y `ADMIN_SESSION_SECRET` en **Environment Variables**.
4. Pulsa **Deploy**.

Cada `git push` a `main` publica una versión nueva automáticamente.

Después de publicar, entra a `/admin` y configura el WhatsApp del negocio (en **Negocio**), los barberos con sus fotos y los servicios. Lo cargado en `localhost` no se transfiere, porque vive en ese navegador.

---

## Pendientes

- **Base de datos.** Hoy cada navegador tiene sus propios datos. Hay que conectar una base de datos (recomendada: Supabase) para que:
  - todos los clientes vean los mismos barberos, fotos y servicios;
  - las horas ocupadas se vean para todos y no haya dos reservas a la misma hora;
  - el dashboard y los reportes muestren todas las reservas;
  - las alertas suenen con reservas de cualquier dispositivo.
- **Notificaciones push** al teléfono del dueño con cada reserva (el service worker ya está listo).
- **Fotos con licencia.** Algunas fotos de ejemplo de los servicios vienen de Freepik Premium, Unsplash+, Pinterest y Bing, y no tienen licencia de uso comercial. Reemplázalas por fotos propias desde **Servicios y precios** antes de usar la web con clientes.

## Créditos

- Fotos de ejemplo de [Unsplash](https://unsplash.com) y [Pexels](https://www.pexels.com) (uso libre).
- Animaciones con [GSAP](https://gsap.com).
- Reportes con [jsPDF](https://github.com/parallax/jsPDF), [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable) y [SheetJS](https://sheetjs.com).
- Fuente [Kanit](https://fonts.google.com/specimen/Kanit) de Google Fonts.
