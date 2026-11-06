import { downloadAvatar } from "@/data/profile-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { isAvatarPath } from "@/domain/avatar-rules";
import { getViewer } from "@/server/session";

/**
 * Serves avatars from the private bucket to signed-in, confirmed students only (A03). Visitors and
 * unknown paths get the same 404, so the route reveals nothing about who has a photo. Storage RLS
 * checks the caller again on the download.
 *
 * The response can only ever be an image: the type is fixed, sniffing is off and a sandboxing CSP
 * applies if someone opens the URL directly. Object names are immutable, so the browser may keep a
 * private copy for an hour.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string; file: string }> }) {
  const { userId, file } = await params;
  const path = `${userId}/${file}`;
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
  if (!isAvatarPath(path)) return notFound();

  const viewer = await getViewer();
  if (viewer.status !== "student") return notFound();

  let blob: Blob | null = null;
  try {
    blob = await downloadAvatar(await createServerDataClient(), path);
  } catch {
    blob = null;
  }
  if (!blob) return notFound();

  return new Response(blob, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(blob.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Disposition": "inline",
      Vary: "Cookie",
    },
  });
}
