import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { clearFirstPhotos } from "./profile-pending";

type Changes = { equipImage?: string | null; heavenImage?: string | null };

async function encode(value: string) {
  const prefix = /^data:image\/(jpeg|png|webp|gif);base64,/i.exec(value);
  if (!prefix || value.length > 3_000_000) throw Error("image");
  const bytes = Buffer.from(value.slice(prefix[0].length), "base64");
  const img = sharp(bytes, { limitInputPixels: 24_000_000, failOn: "error" });
  if ((await img.metadata()).format !== prefix[1].toLowerCase()) throw Error("format");
  const webp = await img.rotate().resize(480, 600, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 74, effort: 5 }).toBuffer();
  const body = webp.length < bytes.length ? "data:image/webp;base64," + webp.toString("base64") : value;
  return { body, rawSize: bytes.length };
}

// Finish CPU work before opening a transaction. Null deletes, undefined leaves the slot alone.
export async function saveWithPreviews<T>(id: number, changes: Changes,
  update: (db: Prisma.TransactionClient) => Promise<T>) {
  const kinds = (["equip", "heaven"] as const).filter(k => changes[`${k}Image`] !== undefined);
  if (!kinds.length) return update(prisma);
  const previews = await Promise.all(kinds.map(async kind => {
    const value = changes[`${kind}Image`];
    return { kind, preview: value == null ? null : await encode(value) };
  })).catch(() => null);
  if (!previews) return null;
  const result = await prisma.$transaction(async tx => {
    const member = await update(tx);
    for (const { kind, preview } of previews) {
      if (!preview) {
        await tx.$executeRaw`DELETE FROM "PhotoPreview" WHERE "memberId"=${id} AND kind=${kind}`;
      } else {
        await tx.$executeRaw`INSERT INTO "PhotoPreview" ("memberId", kind, body, "rawSize")
          VALUES (${id}, ${kind}, ${preview.body}, ${preview.rawSize})
          ON CONFLICT ("memberId", kind) DO UPDATE SET body=excluded.body, "rawSize"=excluded."rawSize"`;
      }
    }
    return member;
  }, { timeout: 15000 });
  clearFirstPhotos(id);
  return result;
}
