import { getCurrentUser } from "@/lib/session";
import { loadPhoto } from "@/lib/profile-read";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Vary": "Cookie",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  const reject = (status: number) => new Response(null, { status, headers });
  const me = await getCurrentUser();
  if (!me) return reject(401);
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  const version = params.get("v") ?? "";
  if ((kind !== "equip" && kind !== "heaven") || !/^[0-9a-f]{64}$/.test(version)) return reject(400);
  const original = params.get("original") === "1";
  const etag = `"${version}"`;
  const conditional = !original && (request.headers.get("if-none-match") ?? "")
    .split(",").some(v => v.trim().replace(/^W\//, "") === etag);
  try {
    const photo = await loadPhoto(me.memberId, kind, version, conditional, original);
    if (!photo) return reject(404);
    const previewHeaders = () => {
      // 프로필 조회마다 DB 버전별 URL을 발급하고 쿠키가 같은 경우에만 재사용한다.
      headers.set("Cache-Control", "private, max-age=90, must-revalidate");
      headers.set("ETag", etag);
    };
    if (photo.status === 304) {
      previewHeaders();
      return new Response(null, { status: 304, headers });
    }
    const prefix = /^data:(image\/(?:jpeg|png|webp|gif));base64,/i.exec(photo.data);
    if (!prefix || photo.data.length > 3_000_000) return reject(415);
    const bytes = Buffer.from(photo.data.slice(prefix[0].length), "base64");
    if (photo.rawSize != null && !original) {
      previewHeaders();
      headers.set("Content-Type", prefix[1].toLowerCase());
      headers.set("Content-Length", String(bytes.length));
      return new Response(new Uint8Array(bytes), { headers });
    }
    const { default: sharp } = await import("sharp");
    const image = sharp(bytes, { limitInputPixels: 24_000_000, failOn: "error" });
    const meta = await image.metadata();
    const mime = meta.format === "jpeg" ? "image/jpeg" : "image/" + meta.format;
    if (mime !== prefix[1].toLowerCase()) return reject(415);
    let body: Buffer = bytes;
    headers.set("Content-Type", mime);
    if (!original) {
      const small = await image.rotate().resize(720, 896, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80, effort: 2 }).toBuffer();
      if (small.length < bytes.length) {
        body = small;
        headers.set("Content-Type", "image/webp");
      }
      previewHeaders();
    }
    headers.set("Content-Length", String(body.length));
    return new Response(new Uint8Array(body), { headers });
  } catch {
    headers.set("Cache-Control", "private, no-store");
    headers.delete("ETag");
    return reject(503);
  }
}
