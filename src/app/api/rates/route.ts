import { requireUser } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";
import { getUsdRate } from "@/lib/server/currency";

export const GET = route(async () => {
  await requireUser();
  return ok(await getUsdRate());
});
