# Despliegue y operación

## PostgreSQL en Supabase

Usar un proyecto dedicado a esta aplicación. La conexión `DATABASE_URL` es un secreto del servidor. Para Vercel se recomienda el pooler en modo transacción (puerto 6543), con TLS y verificación del certificado (`sslmode=verify-full`). Copiar el hostname exacto desde **Connect → Transaction pooler** de Supabase; no deducirlo a partir de la región. Reemplazar la contraseña en la URL usando codificación URL si contiene caracteres especiales.

El driver `pg` limita el pool a una conexión por instancia y usa consultas parametrizadas sin nombre. Cada transacción reserva el mismo cliente hasta confirmar o revertir, y siempre lo devuelve al pool. Esto evita las incompatibilidades de pipelining del pooler compartido con Postgres.js documentadas por [Supabase](https://supabase.com/docs/guides/database/postgres-js). No desactivar la verificación TLS.

Si Node informa `SELF_SIGNED_CERT_IN_CHAIN`, descargar la **CA raíz pública** desde Supabase → Database Settings → SSL Configuration → Download certificate y guardar su PEM completo en `DATABASE_SSL_CA` de Vercel (Production). No es una clave privada. La aplicación conserva la verificación del certificado y del hostname; elimina las opciones SSL de la URI al proporcionar la CA para que `pg` no la sobrescriba. Nunca usar `rejectUnauthorized: false` ni `NODE_TLS_REJECT_UNAUTHORIZED=0`. Ver [SSL de Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement).

Supabase puede exponer tablas del esquema `public` mediante su Data API. Esta app no usa esa API: accede directamente a PostgreSQL desde el servidor. La migración 2 habilita RLS sin políticas públicas en todas sus tablas. No crear políticas anónimas para tickets, sesiones, administradores ni movimientos. Opcionalmente se puede desactivar la Data API si no se necesita.

SQL que aplica automáticamente la migración 2, también útil para verificar la configuración:

```sql
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
```

El propietario de las tablas mantiene acceso desde el servidor. La migración 5 hace explícito el bloqueo con una política restrictiva `block_direct_api` que siempre devuelve false en las 14 tablas, sin conceder acceso a los roles públicos. No guardar la contraseña de conexión en el repositorio ni en variables públicas.

## Instalación inicial

Configurar `DATABASE_URL`, `APP_URL` y un `SETUP_TOKEN` aleatorio de 32 bytes como mínimo. Acceder por HTTPS, abrir `/admin` y crear el administrador usando el token. No hay contraseñas predeterminadas. No compartir el token ni dejarlo en URLs.

Una vez creado el primer administrador, el sistema rechaza cualquier otra alta inicial incluso con el token correcto.

## Catálogo de One Piece desde TCGCSV

La tienda pública muestra solo singles de Pokémon por defecto. La pausa de One Piece bloquea también las nuevas reservas desde carritos antiguos. El stock administrativo, las ventas internas y las reservas ya confirmadas se conservan.

Antes de volver a publicar One Piece, revisa las cantidades y las cartas activas en administración. Configura `NEXT_PUBLIC_ENABLE_ONE_PIECE=true` en Vercel y vuelve a desplegar. Para pausar la publicación, cambia el valor a `false` y vuelve a desplegar.

El catálogo de referencia se descarga en el servidor y se guarda como JSON compacto en las tablas privadas `tcgcsv_catalog_groups` y `tcgcsv_catalog_sync` de Supabase. No se incluyen bases de cartas en el repositorio ni se descargan imágenes. Esta caché es independiente del stock operativo.

- `vercel.json` ejecuta `/api/cron/tcgcsv` una vez al día a las 23:00 UTC, después de la publicación diaria del proveedor. En Hobby la ejecución puede ocurrir dentro de esa hora.
- Configurar `CRON_SECRET` como secreto de Production antes de desplegar. Vercel lo envía como `Authorization: Bearer ...`; sin él el endpoint devuelve 401.
- Primero se consulta `last-updated.txt`. Si no cambió, no se descargan colecciones. Si cambió, se consulta la lista de One Piece (categoría 68) y se descargan solo las colecciones nuevas o con `modifiedOn` diferente.
- Se identifica la aplicación con `User-Agent`, se espera al menos 150 ms entre solicitudes y no se consultan precios, otros juegos ni archivos históricos. Las búsquedas no llaman al proveedor.
- Los archivos nuevos quedan en preparación hasta validar la descarga completa. La publicación es una transacción: si algo falla, continúa disponible toda la versión anterior. Un reintento retoma las colecciones ya descargadas ese día.
- Una concesión temporal en PostgreSQL impide ejecuciones simultáneas y vence si la función se interrumpe. La duración máxima es 300 segundos. El cron de Vercel no reintenta automáticamente una ejecución fallida; la siguiente ejecución retoma lo pendiente.
- Para la primera carga o un reintento operativo, ejecutar una solicitud GET a la ruta del cron usando el mismo secreto desde un entorno seguro. No guardar el secreto en URLs, comandos del historial ni documentos compartidos. El endpoint evita repetir una actualización ya comprobada ese día.

El buscador indica la fecha de la última publicación completa y advierte si la actualización falló o la copia supera 72 horas. Los errores del proceso quedan registrados en los logs de Vercel y en `last_error`; una búsqueda sin primera copia completa ofrece el ingreso manual.

Las cartas existentes de `optcg` o `manual` conservan sus identificadores, precios, cantidades e historial. Los nuevos ingresos de TCGCSV usan el `productId` de TCGplayer para distinguir artes alternativas. Para reponer una entrada anterior, editar su cantidad; no se fusionan automáticamente referencias de proveedores distintos.

Referencias: [uso de TCGCSV](https://tcgcsv.com/docs#usage-guidelines), [cron en Vercel](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

## Carrito y reservas

La migración 4 añade el stock reservado y las tablas privadas de pedidos, líneas, eventos y límite de solicitudes. Aplicarla antes de publicar la versión con el carrito. En Supabase, además de habilitar RLS sin políticas públicas, revocar todos los privilegios de `anon` y `authenticated` sobre las nuevas tablas y sus secuencias. No necesita nuevas variables de entorno.

La compra de una reserva se procesa en `/admin/reservas`: el administrador confirma pago y retiro o cancela indicando el motivo. Las reservas no vencen automáticamente y no hay correos ni mensajes automáticos. Los precios de las líneas se congelan al reservar. El catálogo y las ventas directas descuentan las unidades apartadas de lo disponible.

El PDF se genera bajo demanda sin almacenamiento permanente. Las funciones incluyen la fuente licenciada en `assets/fonts` y el logo mediante `outputFileTracingIncludes`; PDFKit se ejecuta como paquete externo de servidor. Verificar un PDF descargado desde producción después de cambiar esas rutas o la configuración de trazas.

Los tokens privados de consulta y descarga no deben registrarse en logs personalizados ni compartirse públicamente. Enlaces y PDFs son personales. Los límites de reservas no sustituyen una verificación del teléfono.

Una vez que existan reservas pendientes, no volver a una versión que desconozca `reserved_quantity`. Si fuera necesaria una reversión, deshabilitar primero las nuevas reservas y conservar una versión compatible con el cálculo de disponibilidad. Nunca eliminar o reiniciar el stock reservado para resolver una incidencia.

## Respaldo del stock

Los datos locales están en `.data/postgres/`, exclusivos del modo desarrollo. Detener todas las instancias antes de copiar esa carpeta. No ejecutar dos procesos de PGlite sobre la misma carpeta.

En producción, configurar respaldos según el servicio PostgreSQL contratado. Restaurar siempre en una base separada primero. Los precios y cantidades de pruebas no deben introducirse en la base de la tienda.

Los despliegues de preview usan otra base y otro `APP_URL`. Al cambiar dominio, actualizar el origen: las operaciones de escritura rechazan solicitudes de otros orígenes.

## Costos

No se promete operación gratuita permanente. Revisar límites y condiciones de uso comercial de Vercel, capacidad y respaldos de la base y políticas de los proveedores de cartas antes de publicar.

## Primera entrega

La compilación y las pruebas locales no crean cuentas de Vercel ni Supabase, ni un repositorio remoto. El despliegue necesita esos servicios y sus credenciales. El repositorio Git local queda listo para conectarlo a un remoto.
