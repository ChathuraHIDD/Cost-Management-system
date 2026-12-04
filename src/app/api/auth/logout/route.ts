import { clearSession } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";

export const POST = route(async () => {
  await clearSession();
  return ok({ ok: true });
});
