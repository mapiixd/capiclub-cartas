# CapiClub Cartas

Carpeta web de cartas individuales Pokémon y One Piece, con catálogo público y administración privada de stock y tickets de venta.

**Proyecto independiente de `capiclub-inventario`. No comparte base de datos, usuarios, ventas ni stock.**

## Desarrollo local

Requiere Node.js 22 o posterior y npm.

```powershell
cd D:\Proyectos\capiclub-cartas
npm install
npm run dev
```

Abre [el catálogo](http://127.0.0.1:3100) y entra a [Administración](http://127.0.0.1:3100/admin). La primera vez podrás crear el administrador, sin contraseña predeterminada. Usa al menos 12 caracteres.

Sin `DATABASE_URL`, el desarrollo usa **PGlite**, un PostgreSQL embebido que persiste en `.data/postgres/`. No necesitas instalar un servidor de base de datos. Esa carpeta contiene tus datos locales: no se sube a Git y debes respaldarla con la aplicación detenida. No ejecutes dos instancias sobre la misma carpeta.

No se cargan cartas ni ventas de ejemplo en tu inventario. Los tests usan bases aisladas.

Opcionalmente copia `.env.example` a `.env.local` para personalizar el nombre, WhatsApp o la conexión. Reinicia `npm run dev` después de cambiar variables de entorno.

## Funciones de esta primera versión

- Catálogo público sin registro: búsqueda, filtros por juego, set, idioma y condición; orden por nombre o precio; detalle de la carta.
- Sesión de administrador con contraseña derivada con scrypt, cookie HttpOnly y revocación al cerrar sesión.
- Búsqueda de cartas en TCGdex (Pokémon) y OPTCG API (One Piece).
- Ingreso manual si falta una carta o el proveedor no responde. Las imágenes son URLs externas opcionales.
- Stock separado por carta del proveedor, variante, idioma y condición; precio propio de la tienda en CLP enteros.
- Ingresos repetidos del catálogo suman unidades. El ingreso manual crea una variante nueva; para reponer una ya existente se puede editar su cantidad con un motivo.
- Ajustes con motivo, ocultación de cartas e historial de movimientos con responsable.
- Tickets de varias cartas: solo la confirmación descuenta stock. El borrador vive en pantalla y se pierde si cierras o recargas la página.
- Validación de stock y precio, transacciones atómicas y claves de solicitud para evitar ventas duplicadas al reintentar.
- Anulación completa de tickets con reposición de stock una sola vez, sin borrar el historial.
- Ticket imprimible en A4 o guardable como PDF desde el diálogo de impresión del navegador.
- Enlace opcional a WhatsApp. El cliente consulta; la venta siempre la confirma el administrador.

El stock público se consulta al abrir o actualizar la página; no hay sincronización en tiempo real. La confirmación de venta siempre valida contra la base de datos actual.

## Desplegar en Vercel con Supabase

1. Crea un proyecto **nuevo y exclusivo** en Supabase. Usa su conexión PostgreSQL del pooler en modo transacción. No uses la base del inventario local de CapiClub.
2. Sube este repositorio a tu cuenta de Git e impórtalo en Vercel como Next.js.
3. Configura las variables en Vercel:

| Variable                 | Uso                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`           | Conexión PostgreSQL privada. Para Supabase, usa el pooler en puerto 6543 con `?sslmode=require`. Nunca usar prefijo `NEXT_PUBLIC_`. |
| `APP_URL`                | Origen HTTPS exacto del sitio, sin barra final.                                                                                     |
| `SETUP_TOKEN`            | Secreto aleatorio para autorizar la creación del primer administrador.                                                              |
| `NEXT_PUBLIC_STORE_NAME` | Nombre visible; opcional, por defecto CapiClub Cartas.                                                                              |
| `NEXT_PUBLIC_WHATSAPP`   | Número internacional solo con dígitos, por ejemplo `56912345678`; opcional.                                                         |

Genera la clave de instalación localmente:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

4. Ejecuta el despliegue. El esquema inicial se prepara automáticamente en la primera conexión, bajo un bloqueo de migración y en una transacción. También puedes prepararlo con `npm run db:migrate` usando `DATABASE_URL` en el entorno.
5. Abre `/admin`, ingresa tu clave de instalación y crea el administrador. Después de crearlo, el alta inicial queda cerrada. No existe registro público de administradores adicionales.

En producción la aplicación **exige PostgreSQL externo**. No persiste stock en el filesystem temporal de Vercel. Las conexiones usan consultas parametrizadas y prepared statements desactivados para compatibilidad con el pooler.

La base se utiliza solo desde el servidor; no hacen falta claves de Supabase en el navegador. Las migraciones habilitan RLS sin políticas públicas en todas las tablas, para bloquear su lectura anónima mediante la Data API. No agregues políticas públicas; opcionalmente desactiva esa API si no la necesitas. Ver [DEPLOYMENT.md](docs/DEPLOYMENT.md).

La base local no se copia automáticamente a Supabase. Los despliegues de preview deben usar otra base de datos. No apuntarlos a producción para probar ventas.

## Comprobaciones

```powershell
npm run typecheck
npm test
npm run build
```

Los tests de inventario ejecutan PostgreSQL embebido en memoria. Cubren transacciones, última unidad concurrente, idempotencia, precios históricos, precio cambiado, anulaciones, ajustes desactualizados y acceso al stock publicado.

`scripts/prepare-qa.ts` prepara datos exclusivamente de prueba en `.data/qa`, separados de tus datos. Solo usar para desarrollo; el entorno normal no los carga.

## APIs de cartas

- [TCGdex](https://tcgdex.dev/faq): datos, sets e imágenes de Pokémon, con idiomas y cobertura variables.
- [OPTCG API](https://www.optcgapi.com/documentation): cartas de sets, starter decks y promos. Se conserva `card_image_id` para distinguir artes alternativas.

Las búsquedas solo están disponibles al administrador y usan caché en memoria de 15 minutos, con límites de resultados y timeout. El catálogo de la tienda lee sus propios registros; no consulta la API en cada visita. Las imágenes se cargan de forma diferida desde el proveedor y muestran un reemplazo si fallan.

En la verificación inicial del 2 de diciembre de 2026, OPTCG API respondió correctamente; TCGdex presentó `CERT_HAS_EXPIRED`. Se mantiene la validación TLS y se ofrece ingreso manual como alternativa.

## Alcance pendiente

Esta versión no incluye pagos web, cuentas de clientes, reservas, devoluciones parciales, facturación electrónica, recuperación de contraseña por correo, múltiples administradores, carga masiva ni sincronización con otros inventarios. El ticket es un comprobante interno.

Ver [ARCHITECTURE.md](docs/ARCHITECTURE.md) para las decisiones técnicas.
