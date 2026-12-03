import { z } from "zod";
import { NextResponse } from "next/server";
import { privateJson, supabaseService, supabaseUser, workspaceAccount } from "@/lib/supabase-server";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const photo = z.uuid().safeParse((await params).id);
  if (!photo.success) return privateJson({ error: "Evidence unavailable." }, 404);
  const client = await supabaseUser();
  const service = supabaseService();
  if (!client || !service) return privateJson({ error: "Evidence storage is unconfigured." }, 503);
  if (!await workspaceAccount(client)) return privateJson({ error: "Sign in to continue." }, 401);
  const { data: path, error } = await client.rpc("authorized_evidence_path", { photo: photo.data });
  if (error || typeof path !== "string") return privateJson({ error: "Evidence unavailable." }, 404);
  const { data } = await service.storage.from("jjs-evidence").createSignedUrl(path, 60);
  if (!data) return privateJson({ error: "Evidence unavailable." }, 404);
  return NextResponse.redirect(data.signedUrl, { status: 307, headers: { "Cache-Control": "private, no-store" } });
}
