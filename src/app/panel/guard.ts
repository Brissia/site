import { cookies } from "next/headers";
import { COOKIE, validSession } from "@/lib/metrics/auth";

export const isSignedIn = async () => validSession((await cookies()).get(COOKIE)?.value);
