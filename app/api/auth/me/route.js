import { currentUser, jsonError } from "../../../../lib/auth";
export async function GET() {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  return Response.json({ user });
}
