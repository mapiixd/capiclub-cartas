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

El propietario de las tablas mantiene acceso desde el servidor; los roles anónimos no deberían tener políticas. No guardar la contraseña de conexión en el repositorio ni en variables públicas.

## Instalación inicial

Configurar `DATABASE_URL`, `APP_URL` y un `SETUP_TOKEN` aleatorio de 32 bytes como mínimo. Acceder por HTTPS, abrir `/admin` y crear el administrador usando el token. No hay contraseñas predeterminadas. No compartir el token ni dejarlo en URLs.

Una vez creado el primer administrador, el sistema rechaza cualquier otra alta inicial incluso con el token correcto.

## Datos y copias

Los datos locales están en `.data/postgres/`, exclusivos del modo desarrollo. Detener todas las instancias antes de copiar esa carpeta. No ejecutar dos procesos de PGlite sobre la misma carpeta.

En producción, configurar respaldos según el servicio PostgreSQL contratado. Restaurar siempre en una base separada primero. Los precios y cantidades de pruebas no deben introducirse en la base de la tienda.

Los despliegues de preview usan otra base y otro `APP_URL`. Al cambiar dominio, actualizar el origen: las operaciones de escritura rechazan solicitudes de otros orígenes.

## Costos

No se promete operación gratuita permanente. Revisar límites y condiciones de uso comercial de Vercel, capacidad y respaldos de la base y políticas de los proveedores de cartas antes de publicar.

## Primera entrega

La compilación y las pruebas locales no crean cuentas de Vercel ni Supabase, ni un repositorio remoto. El despliegue necesita esos servicios y sus credenciales. El repositorio Git local queda listo para conectarlo a un remoto.
