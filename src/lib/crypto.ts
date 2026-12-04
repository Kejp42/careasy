import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
} from "node:crypto";

/** Ableitung aus AUTH_SECRET – Schlüssel nie im Klartext in der DB. */
function encryptionKey(): Buffer {
  const fromEnv = process.env.AUTH_SECRET?.trim();
  const material =
    fromEnv ||
    (process.env.DATABASE_URL?.trim()
      ? ""
      : "local-demo-only-not-for-production");
  if (!material) {
    throw new Error("AUTH_SECRET fehlt – API-Schlüssel können nicht verschlüsselt werden.");
  }
  return scryptSync(material, "garage-ai-key-v1", 32);
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

export function decryptSecret(payload: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(":");
  if (version !== "v1" || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Ungültiges Schlüssel-Format.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return dec.toString("utf8");
}

export function secretHint(plain: string): string {
  if (plain.length <= 4) return "••••";
  return `••••${plain.slice(-4)}`;
}

export function fingerprintSecret(plain: string): string {
  return createHash("sha256").update(plain).digest("hex").slice(0, 12);
}
