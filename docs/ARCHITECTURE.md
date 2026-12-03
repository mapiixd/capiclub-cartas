# Arquitectura

## Independencia

El repositorio, la base de datos, las sesiones y los movimientos pertenecen exclusivamente a esta carpeta de singles. No existe conexión, importación automática ni escritura al sistema `capiclub-inventario`.

## Aplicación

- Next.js App Router con TypeScript y React. Componentes de servidor para leer datos y cliente para filtros, formularios y borrador del ticket.
- CSS propio responsive, sin framework de componentes. Iconos Lucide. Tipografías web con fallback del sistema.
- Node.js como runtime. Consultas PostgreSQL parametrizadas mediante `pg` en producción y PGlite en desarrollo. Las transacciones reservan un mismo cliente; el pool remoto admite una conexión por instancia.
- One Piece usa un catálogo TCGCSV compacto en Supabase, actualizado diariamente por un cron autenticado. Se descargan solo colecciones modificadas; una zona de preparación por colección permite reanudar fallos y publicar el conjunto completo de forma atómica. Las búsquedas leen la copia publicada sin acceder a TCGCSV.
- `src/server/db.ts`: conexión y aplicación del esquema versionado inicial. `.data/` nunca se versiona.
- `src/server/inventory.ts`: reglas de stock, tickets, historial e idempotencia, independientes del transporte HTTP.
- `src/server/auth.ts`: sesiones opacas de siete días, almacenadas como hash SHA-256. Contraseñas con salt y scrypt. Limitación persistente de intentos por cuenta.
- `src/server/cards.ts`: adaptadores de proveedores; no almacena un catálogo completo.
- `src/app/api/admin/route.ts`: operaciones autenticadas, validación de origen y payloads con Zod. Login y alta inicial tienen reglas propias.
- `src/app/api/cards/route.ts`: búsqueda autenticada para evitar que visitantes consuman las APIs de terceros.

Las páginas privadas verifican la sesión antes de leer datos. El layout también la verifica, pero no es la única protección. Los tickets y movimientos no son públicos.

## Datos

`admins`, `sessions`, `login_attempts`, `stock`, `tickets`, `ticket_lines`, `stock_movements`, `schema_migrations`.

Una fila de stock identifica una carta/arte del proveedor y su variante, idioma y condición física. Los precios son enteros en CLP. Las claves de proveedor y los datos mínimos se conservan para seguir vendiendo aunque una API falle. Las imágenes permanecen en el proveedor.

Para cartas manuales no se deduplica por nombre o código: pueden coincidir en distintas ediciones. El administrador debe ajustar una fila existente para reponerla.

## Confirmación de ventas

1. Validar formato y cantidades, duplicados y clave UUID de la solicitud.
2. Abrir transacción y bloquear la clave de solicitud con advisory lock.
3. Si ya existe, devolver el mismo ticket cuando coincide el contenido; rechazar su reutilización con contenido distinto.
4. Bloquear las cartas ordenadas por UUID para evitar invertir el orden de bloqueos entre dos ventas.
5. Comprobar el precio revisado por el administrador y descontar con `UPDATE ... WHERE active AND quantity - reserved_quantity >= cantidad`.
6. Guardar líneas con nombre, código, variante, idioma, condición y precio históricos; registrar los movimientos y el total.
7. Confirmar la transacción. Si una línea falla, no se guarda el ticket ni se descuenta ninguna carta.

La base impide cantidades negativas. El total de un ticket se limita a 2.000 millones de CLP para conservar enteros exactos en las columnas de esta versión.

## Anulación y ajustes

La anulación bloquea el ticket, repone las líneas y registra quién la realizó en una sola transacción. Reintentar una anulación no vuelve a sumar unidades. El estado y motivo se conservan.

Un ajuste recibe la cantidad que vio el administrador. Si hubo una venta o ingreso desde entonces, se rechaza y se pide actualizar; evita sobrescribir movimientos recientes con un conteo desactualizado.

## Reservas de clientes

La migración 4 agrega `stock.reserved_quantity`, `reservations`, `reservation_lines`, `reservation_events` y `reservation_requests`. `quantity` sigue siendo el stock físico. Una restricción impide que el reservado sea negativo o supere al físico. El catálogo y las ventas directas trabajan sobre `quantity - reserved_quantity`; un ajuste no puede reducir el físico por debajo de lo reservado.

El carrito público guarda referencias y precios revisados en `localStorage`, con esquema versionado y límites. Confirmar requiere nombre, teléfono, una clave UUID y un token de 32 bytes generado mediante Web Crypto. El servidor bloquea la solicitud y las cartas en orden, valida stock/precios y aumenta la cantidad reservada en una transacción. Conserva snapshots de las líneas y un evento. Si una línea falla, se revierte el pedido completo. Reintentar con la misma clave, contenido y token devuelve el mismo pedido sin apartar más unidades.

La consulta de un pedido requiere su token secreto; solo se guarda su hash SHA-256. El número legible no da acceso a los datos. La página y los PDF usan no-store, noindex y no-referrer. Los roles públicos de la Data API no tienen acceso a las tablas; los administradores usan rutas autenticadas. Se limita a tres reservas pendientes por teléfono normalizado y diez reservas por identificador de red por hora. No hay verificación telefónica ni envío de mensajes.

Completar una reserva exige sesión de administrador y bloquea el pedido. En una misma transacción reduce el físico y el reservado, crea una venta al precio histórico, registra movimientos y resuelve el pedido. Repetir la operación no crea otra venta. Cancelar solo reduce el reservado y guarda responsable y motivo. Un pedido resuelto no puede resolverse de otra manera. Anular después el ticket de venta repone el físico una sola vez y el pedido muestra la venta anulada, sin reabrir la reserva.

No se implementa vencimiento automático: las reservas permanecen pendientes hasta resolución administrativa. El cliente recupera sus enlaces en el carrito del mismo dispositivo o conservando el enlace original.

PDFKit genera los PDF en el servidor bajo demanda a partir del snapshot del pedido, con fuente Noto Sans JP estática y subconjunto incrustado. La fuente y el logo son recursos locales incluidos en las funciones; no se descargan imágenes de cartas ni se guardan archivos PDF persistentes. La ruta pública de PDF exige el token del pedido; los PDF administrativos y de venta exigen sesión.

## Límites actuales

Catálogo y administración cargan como máximo 10.000 variantes, con visualización progresiva en pantalla. Tickets e historial muestran los últimos 200 registros. Antes de superar esa escala, implementar paginación y búsqueda en servidor. No hay actualización push del stock.

Las migraciones habilitan RLS en todas las tablas. La migración 5 agrega una política restrictiva `block_direct_api` con `USING (false)` y `WITH CHECK (false)` en las 14 tablas: incluso si después se concedieran permisos o se añadiera por error una política permisiva, el acceso directo de los roles sin bypass de RLS sigue bloqueado. El servidor utiliza la conexión del propietario, que conserva su acceso. Los roles públicos de Supabase tampoco tienen privilegios sobre tablas ni secuencias. La misma migración añade índices de las cinco claves foráneas que no tenían cobertura.

Los cambios futuros deben agregarse como migraciones nuevas; editar una migración aplicada no modifica bases ya creadas. Un aviso informativo de índice todavía sin uso no justifica eliminar un índice que cubre una clave foránea o una consulta necesaria.
