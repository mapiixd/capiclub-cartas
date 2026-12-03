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
5. Comprobar el precio revisado por el administrador y descontar con `UPDATE ... WHERE active AND quantity >= cantidad`.
6. Guardar líneas con nombre, código, variante, idioma, condición y precio históricos; registrar los movimientos y el total.
7. Confirmar la transacción. Si una línea falla, no se guarda el ticket ni se descuenta ninguna carta.

La base impide cantidades negativas. El total de un ticket se limita a 2.000 millones de CLP para conservar enteros exactos en las columnas de esta versión.

## Anulación y ajustes

La anulación bloquea el ticket, repone las líneas y registra quién la realizó en una sola transacción. Reintentar una anulación no vuelve a sumar unidades. El estado y motivo se conservan.

Un ajuste recibe la cantidad que vio el administrador. Si hubo una venta o ingreso desde entonces, se rechaza y se pide actualizar; evita sobrescribir movimientos recientes con un conteo desactualizado.

## Límites actuales

Catálogo y administración cargan como máximo 10.000 variantes, con visualización progresiva en pantalla. Tickets e historial muestran los últimos 200 registros. Antes de superar esa escala, implementar paginación y búsqueda en servidor. No hay actualización push del stock.

Se implementan el esquema inicial (migración 1) y RLS sin políticas públicas para las tablas (migración 2). Los cambios futuros deben agregarse como migraciones nuevas; editar una migración aplicada no modifica bases ya creadas.
