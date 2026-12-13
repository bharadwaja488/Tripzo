import { endpoint } from "@/lib/server";
import { database } from "@/lib/database";
import { planning } from "@/lib/planning";
type Context = { params: Promise<{ id: string }> };
export function GET(req: Request, c: Context) {
  return endpoint(req, async () => database(req, (await c.params).id));
}
export const PATCH = GET,
  DELETE = GET;
export async function POST(req: Request, c: Context) {
  return planning(req, (await c.params).id, process.env);
}
