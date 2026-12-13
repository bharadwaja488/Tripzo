import { endpoint } from "@/lib/server";
import { database } from "@/lib/database";
export function GET(req: Request) {
  return endpoint(req, () => database(req));
}
export const POST = GET;
