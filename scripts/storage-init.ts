import { asegurarBucket, configStorage } from "../lib/storage/index.ts";

/** Crea el bucket privado de capturas si no existe. Idempotente; reintenta mientras MinIO arranca. */
let config: ReturnType<typeof configStorage>;
try {
  config = configStorage();
} catch (e) {
  console.error(`${e instanceof Error ? e.message : e} Copia las variables S3_* de .env.example a .env.local.`);
  process.exit(1);
}
let ultimoError: unknown;
for (let intento = 1; intento <= 30; intento++) {
  try {
    await asegurarBucket(config);
    console.log(`Bucket listo: ${config.bucket} (${config.endpoint ?? "S3"})`);
    process.exit(0);
  } catch (e) {
    ultimoError = e;
    await new Promise((r) => setTimeout(r, 1000));
  }
}
console.error("No se pudo crear el bucket:", ultimoError instanceof Error ? ultimoError.message : ultimoError);
process.exit(1);
