import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

/**
 * Almacenamiento S3-compatible (Amazon S3 en producción, MinIO en local) para las capturas de las entregas (D4, I19).
 * El bucket es PRIVADO: no se publica ninguna política. Todo acceso de lectura pasa por una URL
 * firmada de vida corta que emite el servidor SOLO después de comprobar dueño o superadmin
 * (`lib/entregas/acceso.ts`). Nada más en la app habla con el bucket.
 */

/** Vida de una URL firmada. Corta a propósito: alcanza para que el navegador cargue la imagen. */
export const VIDA_URL_FIRMADA_SEG = 60;

export type ConfigStorage = {
  /** Solo MinIO local. En AWS va vacío: el SDK usa el endpoint de S3 de la región. */
  endpoint?: string;
  /** Endpoint con el que el NAVEGADOR llega al bucket, si difiere del interno. */
  endpointPublico?: string;
  region: string;
  /** Opcionales: sin ellas el SDK usa la cadena por defecto (en ECS, el rol de la tarea). */
  accessKey?: string;
  secretKey?: string;
  bucket: string;
  pathStyle: boolean;
};

export class StorageNoConfigurado extends Error {
  constructor(faltan: string[]) {
    super(`Falta configurar el almacenamiento de capturas (${faltan.join(", ")}).`);
    this.name = "StorageNoConfigurado";
  }
}

/** Lee la configuración del entorno en el momento de usarla (nunca en el import). */
export function configStorage(env: Record<string, string | undefined> = process.env): ConfigStorage {
  const faltan = ["S3_BUCKET"].filter((k) => !env[k]?.trim());
  const accessKey = env.S3_ACCESS_KEY?.trim() || undefined;
  const secretKey = env.S3_SECRET_KEY?.trim() || undefined;
  // Las claves van las dos o ninguna: media pareja es un error de configuración, no un rol de IAM.
  if (Boolean(accessKey) !== Boolean(secretKey)) faltan.push(accessKey ? "S3_SECRET_KEY" : "S3_ACCESS_KEY");
  if (faltan.length) throw new StorageNoConfigurado(faltan);
  const endpoint = env.S3_ENDPOINT?.trim() || undefined;
  const forzar = env.S3_FORCE_PATH_STYLE?.trim();
  return {
    endpoint,
    endpointPublico: env.S3_PUBLIC_ENDPOINT?.trim() || endpoint,
    region: env.S3_REGION?.trim() || "us-east-1",
    accessKey,
    secretKey,
    bucket: env.S3_BUCKET!.trim(),
    // Con endpoint propio (MinIO) se usa path-style salvo que se pida lo contrario; en AWS, virtual-hosted.
    pathStyle: forzar ? forzar !== "0" : Boolean(endpoint),
  };
}

function cliente(endpoint: string | undefined, c: ConfigStorage) {
  return new S3Client({
    ...(endpoint ? { endpoint } : {}),
    region: c.region,
    forcePathStyle: c.pathStyle,
    ...(c.accessKey && c.secretKey ? { credentials: { accessKeyId: c.accessKey, secretAccessKey: c.secretKey } } : {}),
  });
}

const g = globalThis as unknown as { __academiaBucketsListos?: Set<string> };

/**
 * Crea el bucket si no existe (idempotente). Se llama desde `pnpm storage:init` y, FUERA de
 * producción, antes del primer uso. En producción el bucket lo crea la infraestructura (CloudFormation).
 */
export async function asegurarBucket(c: ConfigStorage = configStorage()): Promise<void> {
  const s3 = cliente(c.endpoint, c);
  try {
    await s3.send(new HeadBucketCommand({ Bucket: c.bucket }));
  } catch {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: c.bucket }));
    } catch (e) {
      // Otra instancia lo creó entre el HEAD y el CREATE: está bien.
      const nombre = (e as { name?: string }).name;
      if (nombre !== "BucketAlreadyOwnedByYou" && nombre !== "BucketAlreadyExists") throw e;
    }
  }
}

async function listo(c: ConfigStorage) {
  // Se lee del objeto env en runtime: `process.env.NODE_ENV` literal lo reemplaza Next al compilar.
  const env: Record<string, string | undefined> = process.env;
  if (env.NODE_ENV === "production") return;
  g.__academiaBucketsListos ??= new Set();
  if (g.__academiaBucketsListos.has(c.bucket)) return;
  await asegurarBucket(c);
  g.__academiaBucketsListos.add(c.bucket);
}

export async function guardarObjeto(clave: string, cuerpo: Uint8Array, contentType: string): Promise<void> {
  const c = configStorage();
  await listo(c);
  await cliente(c.endpoint, c).send(
    new PutObjectCommand({
      Bucket: c.bucket,
      Key: clave,
      Body: cuerpo,
      ContentType: contentType,
      ContentLength: cuerpo.byteLength,
      CacheControl: "private, no-store",
      ContentDisposition: "inline",
    }),
  );
}

export async function borrarObjeto(clave: string): Promise<void> {
  const c = configStorage();
  await cliente(c.endpoint, c).send(new DeleteObjectCommand({ Bucket: c.bucket, Key: clave }));
}

/** URL firmada de lectura. El que llama ya comprobó que la persona puede ver ESTE objeto. */
export async function urlFirmada(clave: string, vidaSeg: number = VIDA_URL_FIRMADA_SEG): Promise<string> {
  const c = configStorage();
  // Import diferido: `scripts/storage-init.ts` (demo mínima) carga este módulo en la imagen, donde el
  // presigner no está como paquete suelto; solo la app lo necesita, y la app lo trae empaquetado.
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  return getSignedUrl(cliente(c.endpointPublico, c), new GetObjectCommand({ Bucket: c.bucket, Key: clave }), {
    expiresIn: vidaSeg,
  });
}
