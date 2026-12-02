import { getDb } from "../src/server/db";
const db = await getDb();
console.log("Base de datos y esquema preparados.");
await db.close();
