import { DeleteBucketCommand, DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { asegurarBucket, configStorage } from "../../lib/storage/index.ts";

/** Cliente directo al bucket de PRUEBA, solo para comprobar lo que quedó guardado (o no). */
function s3() {
  const c = configStorage();
  return new S3Client({
    endpoint: c.endpoint,
    region: c.region,
    forcePathStyle: true,
    credentials: { accessKeyId: c.accessKey!, secretAccessKey: c.secretKey! },
  });
}

export async function objetoExiste(clave: string): Promise<boolean> {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: configStorage().bucket, Key: clave }));
    return true;
  } catch {
    return false;
  }
}

export async function claves(): Promise<string[]> {
  const r = await s3().send(new ListObjectsV2Command({ Bucket: configStorage().bucket }));
  return (r.Contents ?? []).map((o) => o.Key!);
}

/** Vacía el bucket de pruebas entre tests (lo crea si no existe). */
export async function vaciarBucket(): Promise<void> {
  await asegurarBucket();
  const cliente = s3();
  const bucket = configStorage().bucket;
  for (const clave of await claves()) await cliente.send(new DeleteObjectCommand({ Bucket: bucket, Key: clave }));
}

export async function borrarBucket(): Promise<void> {
  await vaciarBucket();
  await s3().send(new DeleteBucketCommand({ Bucket: configStorage().bucket }));
}
