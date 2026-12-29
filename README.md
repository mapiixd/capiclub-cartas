# CapiClub Cartas

Carpeta web de cartas individuales Pokémon y One Piece, con catálogo público y administración privada de stock y tickets de venta.

**Proyecto independiente de `capiclub-inventario`. No comparte base de datos, usuarios, ventas ni stock.**

## Desarrollo local

Requiere Node.js 22 o posterior y npm. Abre una terminal en la raíz del repositorio, donde está `package.json`, y ejecuta los siguientes comandos.

```powershell
npm install
npm run dev
```

Abre [el catálogo](http://127.0.0.1:3100) y entra a [Administración](http://127.0.0.1:3100/admin). La primera vez podrás crear el administrador, sin contraseña predeterminada. Usa al menos 12 caracteres.

La dirección principal `/` es la vista para compartir con clientes: no muestra enlaces al login ni a la administración, incluso si el catálogo está vacío. La tienda entra directamente por `/admin`, que muestra el acceso privado. El panel y las operaciones de stock y tickets exigen sesión; separar la navegación no sustituye esa autenticación.

Sin `DATABASE_URL`, el desarrollo usa **PGlite**, un PostgreSQL embebido que persiste en `.data/postgres/`. No necesitas instalar un servidor de base de datos. Esa carpeta contiene tus datos locales: no se sube a Git y debes respaldarla con la aplicación detenida. No ejecutes dos instancias sobre la misma carpeta.

El inicio de la aplicación no carga datos de ejemplo automáticamente. Los tests usan bases aisladas.

### Cartas de prueba solicitadas

`fixtures/requested-demo-cards.json` contiene las 20 cartas solicitadas el 2 de diciembre de 2026: 10 de One Piece (OP17/OP18) y 10 de Pokémon. Son versiones regulares en inglés, condición NM, con **3 unidades y un precio ficticio de 1.000 CLP por carta**. El archivo conserva las referencias de origen; solo incluye estas cartas, no bases completas.

Con el servidor detenido, la carga explícita se ejecuta con:

```powershell
npm run seed:demo -- --confirm-local-demo
```

Solo escribe en `.data/postgres`, rechaza conexiones de producción y no duplica las cartas ni reinicia sus cantidades al repetirla. Conserva las cuentas existentes. Si todavía no existe un administrador, deja habilitada su creación y prepara las cartas como stock inicial de prueba, sin generar credenciales ni movimientos operativos a nombre de una persona inexistente. Con administrador existente, registra los ingresos en el historial.

Para Pokémon sin edición especificada se eligieron: Crispin (Stellar Crown), Talonflame ex (Delta Reign), Budew (Prismatic Evolutions), Dreepy/Drakloak/Dragapult ex (Twilight Masquerade), Ultra Ball (Scarlet & Violet), Boss's Orders (Paldea Evolved) y Fezandipiti ex (Shrouded Fable). Mew ex se corrigió a **30th Celebration, 066/128** por indicación del usuario. Las cartas de Pokémon y OP18 se ingresan como referencias manuales verificadas porque el proveedor activo todavía no entrega esos datos; sus imágenes siguen siendo externas.

Opcionalmente copia `.env.example` a `.env.local` para personalizar el nombre, WhatsApp o la conexión. Reinicia `npm run dev` después de cambiar variables de entorno.

## Funciones de esta primera versión

- Catálogo público sin registro: búsqueda, filtros por juego, set, idioma y condición; orden por nombre o precio; detalle de la carta.
- Sesión de administrador con contraseña derivada con scrypt, cookie HttpOnly y revocación al cerrar sesión.
- Búsqueda de cartas en TCGdex (Pokémon) y un catálogo diario de TCGCSV / TCGplayer (One Piece).
- Los resultados muestran su edición y permiten ampliar la imagen con un zoom de 2×. Pokémon consulta las ediciones del idioma elegido y excluye las colecciones de Pokémon Pocket, incluso al buscar por código.
- Ingreso manual si falta una carta o el proveedor no responde. Las imágenes son URLs externas opcionales.
- Stock separado por carta del proveedor, variante, idioma y condición; precio propio de la tienda en CLP enteros.
- Ingresos repetidos del catálogo suman unidades. El ingreso manual crea una variante nueva; para reponer una ya existente se puede editar su cantidad con un motivo.
- Ajustes con motivo, ocultación de cartas e historial de movimientos con responsable.
- Tickets de varias cartas: solo la confirmación descuenta stock. El borrador vive en pantalla y se pierde si cierras o recargas la página.
- Validación de stock y precio, transacciones atómicas y claves de solicitud para evitar ventas duplicadas al reintentar.
- Anulación completa de tickets con reposición de stock una sola vez, sin borrar el historial.
- Carrito público persistente en el dispositivo. El cliente confirma una reserva con nombre y teléfono, sin crear una cuenta; añadir al carrito no bloquea unidades.
- Reservas pendientes de retiro, con código y enlace privado. El administrador puede efectuar la compra al recibir el pago en tienda o cancelar para liberar las unidades.
- Tickets de reserva y venta descargables como archivos PDF con logo, detalle de variantes, total y paginación; también se conserva la impresión del ticket de venta.
- Enlace opcional a WhatsApp para consultas.

El stock público se consulta al abrir o actualizar la página; no hay sincronización en tiempo real. La confirmación de venta o reserva siempre valida contra la base de datos actual. Las reservas permanecen pendientes hasta que el administrador las complete o cancele; no vencen automáticamente. Los precios confirmados quedan guardados y se mantienen al retirar.

El inventario administrativo distingue stock físico, reservado y disponible. El catálogo y las ventas directas muestran solo unidades disponibles. La reserva no registra una venta: el retiro descuenta el stock físico una sola vez y crea el ticket de venta. Cancelar la reserva únicamente libera las unidades apartadas.

## Desplegar en Vercel con Supabase

1. Crea un proyecto **nuevo y exclusivo** en Supabase. Usa su conexión PostgreSQL del pooler en modo transacción. No uses la base del inventario local de CapiClub.
2. Sube este repositorio a tu cuenta de Git e impórtalo en Vercel como Next.js.
3. Configura las variables en Vercel:

| Variable                 | Uso                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`           | Conexión PostgreSQL privada. Para Supabase, usa el pooler en puerto 6543 con `?sslmode=verify-full`. Nunca usar prefijo `NEXT_PUBLIC_`. |
| `DATABASE_SSL_CA`        | Certificado raíz público PEM de Supabase, descargado desde Database Settings → SSL Configuration. Necesario si Node no confía en su CA. |
| `APP_URL`                | Origen HTTPS exacto del sitio, sin barra final.                                                                                         |
| `SETUP_TOKEN`            | Secreto aleatorio para autorizar la creación del primer administrador.                                                                  |
| `NEXT_PUBLIC_STORE_NAME` | Nombre visible; opcional, por defecto CapiClub Cartas.                                                                                  |
| `NEXT_PUBLIC_WHATSAPP`   | Número internacional solo con dígitos, por ejemplo `56912345678`; opcional.                                                             |

Genera la clave de instalación localmente:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

4. Ejecuta el despliegue. El esquema inicial se prepara automáticamente en la primera conexión, bajo un bloqueo de migración y en una transacción. También puedes prepararlo con `npm run db:migrate` usando `DATABASE_URL` en el entorno.
5. Abre `/admin`, ingresa tu clave de instalación y crea el administrador. Después de crearlo, el alta inicial queda cerrada. No existe registro público de administradores adicionales.

En producción la aplicación **exige PostgreSQL externo**. No persiste stock en el filesystem temporal de Vercel. Las conexiones usan `pg`, consultas parametrizadas sin nombre y una conexión por instancia para compatibilidad con el pooler. Cada transacción usa un mismo cliente hasta confirmar o revertir.

La base se utiliza solo desde el servidor; no hacen falta claves de Supabase en el navegador. Las migraciones habilitan RLS y un bloqueo restrictivo explícito en todas las tablas, para impedir el acceso directo mediante la Data API. No agregues permisos públicos; opcionalmente desactiva esa API si no la necesitas. Ver [DEPLOYMENT.md](docs/DEPLOYMENT.md).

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
- [TCGCSV](https://tcgcsv.com/docs): One Piece en inglés, incluidos sets recientes como OP18. Guarda metadatos compactos en Supabase y usa `productId` para distinguir las artes alternativas. Las referencias antiguas de OPTCG API siguen siendo válidas en el inventario existente.

Las búsquedas solo están disponibles al administrador. Pokémon usa caché en memoria de 15 minutos, límites de resultados y timeout. One Piece lee una copia persistente del catálogo en Supabase: el servidor comprueba una vez al día la fecha de publicación de TCGCSV y descarga únicamente las colecciones nuevas o modificadas. Conserva toda la última versión válida si la actualización falla, y puede retomar archivos ya descargados. No se descargan imágenes, precios ni historiales. El catálogo público lee exclusivamente el stock de la tienda.

Configurar `CRON_SECRET` en Vercel Production para la tarea diaria de las 23:00 UTC y ejecutar la primera carga autenticada. Ver [operación de las descargas](docs/DEPLOYMENT.md#catálogo-de-one-piece-desde-tcgcsv). Las imágenes se cargan de forma diferida desde el proveedor y muestran un reemplazo si fallan.

En la verificación inicial del 2 de diciembre de 2026, OPTCG API respondió correctamente; TCGdex presentó `CERT_HAS_EXPIRED`. Se mantiene la validación TLS y se ofrece ingreso manual como alternativa.

## Alcance pendiente

Esta versión no incluye pagos web, cuentas de clientes, vencimiento automático de reservas, verificación del teléfono, notificaciones automáticas, devoluciones parciales, facturación electrónica, recuperación de contraseña por correo, múltiples administradores, carga masiva ni sincronización con otros inventarios. El ticket es un comprobante interno.

Ver [ARCHITECTURE.md](docs/ARCHITECTURE.md) para las decisiones técnicas.
