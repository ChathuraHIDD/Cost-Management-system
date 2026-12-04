import { requireUser, toSafeUser } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";

export const GET = route(async () => ok({ user: toSafeUser(await requireUser()) }));
