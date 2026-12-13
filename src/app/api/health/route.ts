import { health } from "@/lib/planning";
export const dynamic = "force-dynamic";
export function GET() {
  return health(process.env);
}
