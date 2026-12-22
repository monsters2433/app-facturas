# Facturas

Aplicación web sencilla para compartir facturas entre dos personas:

- **Administrador (Aleix):** sube facturas desde el móvil (foto con la cámara, o un PDF/imagen), con fecha, concepto e importe opcionales. Puede ver la lista y borrar facturas.
- **Cliente:** entra con su email y contraseña, ve las facturas de cada mes, descarga cada archivo o **todo el mes en un ZIP**.

No hay registro público: los dos usuarios se crean a mano en Supabase. Se puede instalar en el móvil como si fuera una app ("Añadir a pantalla de inicio").

Tecnología: Next.js (App Router) + Tailwind CSS, alojado en **Vercel** (gratis) y con base de datos, usuarios y archivos en **Supabase** (gratis).

---

## Índice

1. [Crear el proyecto en Supabase](#1-crear-el-proyecto-en-supabase)
2. [Crear las tablas y la seguridad (schema.sql)](#2-crear-las-tablas-y-la-seguridad-schemasql)
3. [Desactivar el registro público](#3-desactivar-el-registro-público)
4. [Crear los dos usuarios](#4-crear-los-dos-usuarios)
5. [Convertirte en administrador](#5-convertirte-en-administrador)
6. [Copiar la URL y la clave del proyecto](#6-copiar-la-url-y-la-clave-del-proyecto)
7. [Subir el código a GitHub](#7-subir-el-código-a-github)
8. [Publicar en Vercel](#8-publicar-en-vercel)
9. [Instalar en el móvil](#9-instalar-en-el-móvil)
10. [Uso diario](#10-uso-diario)
11. [Probar en tu ordenador (opcional)](#11-probar-en-tu-ordenador-opcional)
12. [Problemas frecuentes](#12-problemas-frecuentes)

---

## 1. Crear el proyecto en Supabase

1. Entra en <https://supabase.com> y pulsa **Start your project**. Regístrate (con GitHub o con email).
2. Pulsa **New project**.
3. Rellena:
   - **Name:** `facturas`
   - **Database Password:** pulsa *Generate a password* y **guárdala** en un lugar seguro (no la necesitará la app, pero conviene tenerla).
   - **Region:** elige una de Europa, por ejemplo *West EU (Ireland)* o *Central EU (Frankfurt)*.
4. Pulsa **Create new project** y espera un par de minutos a que termine.

## 2. Crear las tablas y la seguridad (schema.sql)

1. En el menú de la izquierda de Supabase, abre **SQL Editor**.
2. Pulsa **New query** (o el botón **+**).
3. Abre el archivo [`supabase/schema.sql`](supabase/schema.sql) de este repositorio, copia **todo** su contenido y pégalo en el editor.
4. Pulsa **Run** (o `Ctrl + Enter`). Debe aparecer *Success. No rows returned*.

Esto crea:

- La tabla `profiles` (el rol de cada usuario: `admin` o `cliente`) y un *trigger* que crea el perfil automáticamente como `cliente` cada vez que se añade un usuario.
- La tabla `invoices` (las facturas).
- La función `is_admin()` y las reglas de seguridad (RLS): los dos pueden ver y subir facturas, solo el admin puede borrarlas.
- El *bucket* privado `facturas` en Storage (máximo 20 MB por archivo, solo PDF e imágenes) con sus reglas de acceso.

> Puedes volver a ejecutar el script cuando quieras: no borra datos ni duplica nada.

> **Mejoras de diciembre de 2026:** después de `schema.sql`, ejecuta también
> `supabase/migrations/20261205_mejoras.sql` (editar facturas, estado, duplicados,
> avisos de seguridad y ruta de subida). Es idempotente.
> Después ejecuta `20261206_integraciones.sql` y `20261222_endurecimiento.sql`, en ese orden.
>
> **Vercel:** las variables `NEXT_PUBLIC_SUPABASE_*` deben estar activas en
> **Production y Preview**, y tras cambiarlas hay que volver a desplegar
> (se incrustan en la app al compilar).

## 3. Desactivar el registro público

Para que nadie más pueda crearse una cuenta:

1. Menú izquierdo → **Authentication** → **Sign In / Providers**.
2. Desactiva **Allow new users to sign up**.
3. Pulsa **Save changes**.

(El método **Email** debe seguir activado: es el que usamos para entrar.)

## 4. Crear los dos usuarios

1. Menú izquierdo → **Authentication** → **Users**.
2. Pulsa **Add user** → **Create new user**.
3. Escribe **tu** email y una contraseña, y marca **Auto Confirm User**. Pulsa **Create user**.
4. Repite el paso 2 y 3 con el email y la contraseña de la otra persona (el cliente).

Pásale su contraseña al cliente por un canal privado. Si algún día hay que cambiarla: en la lista de usuarios, pulsa los tres puntos del usuario → *Send password recovery* (le llegará un email), o bórralo y créalo de nuevo.

## 5. Convertirte en administrador

Todos los usuarios nuevos son `cliente`. Para que tú seas `admin`:

1. **SQL Editor** → **New query**.
2. Pega esto, **cambiando `TU_EMAIL` por tu email** (el que usaste en el paso 4), y pulsa **Run**:

   ```sql
   update profiles set role='admin' where id=(select id from auth.users where email='TU_EMAIL');
   ```

3. Para comprobarlo, ejecuta:

   ```sql
   select u.email, p.role from public.profiles p join auth.users u on u.id = p.id;
   ```

   Debe salir tu email con `admin` y el del cliente con `cliente`.

(Lo mismo está en [`supabase/hacer-admin.sql`](supabase/hacer-admin.sql).)

## 6. Copiar la URL y la clave del proyecto

Necesitas dos datos. Los encuentras pulsando el botón **Connect** de la parte de arriba del panel de Supabase, o en **Project Settings**:

| Dato | Dónde está | Aspecto |
| --- | --- | --- |
| **Project URL** | *Project Settings → Data API* (o *Connect*) | `https://abcdefghijklmnop.supabase.co` |
| **Publishable key** | *Project Settings → API Keys* | `sb_publishable_...` |

Supabase ha renombrado las claves: la antigua **anon key** (empieza por `eyJ...`, en la pestaña *Legacy API keys*) ahora se llama **publishable key** (empieza por `sb_publishable_...`). **La app acepta cualquiera de las dos.** Usa la *publishable* si la tienes.

> ⚠️ **Nunca** uses la *secret key* ni la *service_role key*: esas dan acceso total y no deben estar en la web.

## 7. Subir el código a GitHub

Vercel publica la web a partir de un repositorio de GitHub. Si aún no está subido:

1. Crea una cuenta en <https://github.com> (si no la tienes).
2. Crea un repositorio nuevo llamado `facturas-app` en la cuenta `monsters2433` (puede ser **privado**). No marques "Add a README".
3. Desde la carpeta del proyecto en tu ordenador:

   ```bash
   git remote add origin https://github.com/monsters2433/facturas-app.git
   git push -u origin main
   ```

## 8. Publicar en Vercel

1. Entra en <https://vercel.com> y pulsa **Sign Up**. Elige el plan **Hobby** (gratis) y regístrate **con GitHub** (así se conectan solos).
2. En el panel, pulsa **Add New…** → **Project**.
3. En *Import Git Repository* busca `monsters2433/facturas-app` y pulsa **Import**. (Si no aparece, pulsa *Adjust GitHub App Permissions* y da acceso a ese repositorio.)
4. *Framework Preset* debe decir **Next.js** (lo detecta solo). No cambies nada más.
5. Abre **Environment Variables** y añade estas dos:

   | Key | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | tu *Project URL* del paso 6 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | tu *publishable key* del paso 6 |

   (Si usas la clave antigua, el nombre de la variable puede ser `NEXT_PUBLIC_SUPABASE_ANON_KEY` en lugar de la segunda.)

6. Pulsa **Deploy** y espera 1–2 minutos.
7. Al terminar verás una dirección del tipo `https://facturas-app-xxxx.vercel.app`. ¡Esa es tu app!

> Si cambias las variables más tarde, tienes que volver a publicar: *Deployments* → los tres puntos del último → **Redeploy**. Las variables se "graban" en el momento de publicar.

Cada vez que subas cambios a la rama `main` de GitHub, Vercel publicará la nueva versión automáticamente.

## 9. Instalar en el móvil

Abre la dirección `https://...vercel.app` en el móvil, inicia sesión y:

- **iPhone (Safari):** botón **Compartir** (cuadrado con flecha) → **Añadir a pantalla de inicio** → **Añadir**.
- **Android (Chrome):** menú **⋮** → **Añadir a pantalla de inicio** (o **Instalar aplicación**) → **Añadir**.

Aparecerá el icono verde "Facturas" como una app más. Haz lo mismo en el móvil del cliente.

## 10. Uso diario

**Admin (tú):**

1. Abre la app. Entrarás directamente en **Subir factura**.
2. Pulsa **Hacer foto** (abre la cámara) o **PDF o imagen** (elige un archivo).
3. Si quieres, cambia la fecha (por defecto hoy), escribe el concepto y el importe (por ejemplo `125,50`).
4. Pulsa **Subir factura**. Verás una barra de progreso y un mensaje de confirmación.
5. Debajo tienes la lista del mes, con botones para **Descargar** o **Borrar**. Con las flechas ‹ › cambias de mes.

Las fotos muy grandes se reducen automáticamente antes de subirse (para ir más rápido con datos móviles). El tamaño máximo es 20 MB.

**Cliente:**

1. Abre la app e inicia sesión.
2. Verás las facturas del mes actual. Cambia de mes con las flechas ‹ › o tocando el nombre del mes.
3. **Descargar** baja una factura; **Descargar todo el mes (ZIP)** baja todas las del mes en un único archivo.

Las facturas se ordenan por la **fecha de la factura**, no por el día en que se subieron.

## 11. Probar en tu ordenador (opcional)

Solo si quieres hacer cambios en el código. Necesitas [Node.js](https://nodejs.org) 20.9 o superior.

```bash
cp .env.example .env.local   # y rellena la URL y la clave de Supabase
npm install
npm run dev
```

Abre <http://localhost:3000>. Otros comandos útiles:

```bash
npm run lint     # revisa el código
npm run build    # compila como en producción
```

Para regenerar los iconos tras cambiar `public/icons/icon.svg`: `node scripts/generar-iconos.mjs`.

## 12. Problemas frecuentes

| Problema | Solución |
| --- | --- |
| La web muestra "Faltan las variables de entorno…" | Revisa el paso 8.5 en Vercel y haz **Redeploy**. |
| "Email o contraseña incorrectos" | Revisa el usuario en *Authentication → Users*. Si hace falta, bórralo y créalo otra vez (con *Auto Confirm User*). |
| "Tu usuario no tiene acceso" | El usuario no tiene fila en `profiles`. Vuelve a ejecutar `supabase/schema.sql` (crea los perfiles que falten). |
| Soy admin pero entro a la vista de cliente | No has hecho el paso 5, o el email no coincide exactamente. Ejecuta la consulta de comprobación. Luego cierra sesión y vuelve a entrar. |
| "Error al subir el archivo (403…)" | El usuario no tiene perfil o no se ejecutó bien `schema.sql`. |
| "Error al subir el archivo (413…)" | El archivo supera 20 MB. |
| El ZIP tarda o falla con muchísimas facturas | Descárgalas una a una o en meses distintos. (Límite de 60 s por descarga en el plan gratuito de Vercel.) |

---

### Estructura del proyecto

```
src/
  app/
    login/            Página de inicio de sesión
    subir/            Subida de facturas + lista (los dos usuarios)
    facturas/         Lista mensual, descargas y ZIP
    sin-acceso/       Usuario sin perfil
    api/descargar/    Genera un enlace firmado (60 s) y descarga el archivo
    api/zip/          Genera el ZIP del mes al vuelo
    actions.ts        Entrar, salir y borrar (Server Actions)
    manifest.ts       Manifest de la PWA
  components/         Formulario de subida, lista, selector de mes…
  lib/                Supabase, formatos (fechas, euros) y utilidades
  proxy.ts            Refresca la sesión y protege todas las páginas
supabase/
  schema.sql          Script único para el SQL Editor
  hacer-admin.sql     Convertir un usuario en admin
public/icons/         Iconos de la app
```

### Seguridad

- Los archivos están en un bucket **privado**. Solo se descargan mediante enlaces firmados que caducan a los **60 segundos**, generados en el servidor tras comprobar la sesión.
- Las reglas RLS de la base de datos y de Storage impiden que el cliente suba o borre nada, aunque lo intentara saltándose la web.
- Nadie puede cambiarse el rol desde la app: solo desde el panel de Supabase.
