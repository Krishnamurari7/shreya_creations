import { z } from "zod";
import { adminContext, bodyOf, failure, json } from "@/lib/student-store/http";

export const dynamic = "force-dynamic";

const schema = z.object({ registration_id: z.uuid(), course_id: z.uuid() }).strict();

export async function POST(request) {
  const ctx = await adminContext(true);
  if (ctx.error) return ctx.error;

  let input;
  try { input = schema.parse(await bodyOf(request)); }
  catch { return failure("Select a registration and course", 400); }

  const [{ data: registration }, { data: course }] = await Promise.all([
    ctx.db.from("student_registrations").select("id,email").eq("id", input.registration_id).maybeSingle(),
    ctx.db.from("courses").select("id").eq("id", input.course_id).maybeSingle(),
  ]);
  if (!registration || !course) return failure("Registration or course not found", 404);
  if (!registration.email) return failure("An email is required to verify the student account", 400);

  const { data, error } = await ctx.db.from("store_admissions").insert({
    ...input,
    approved_by: ctx.session.userId,
  }).select("registration_id,course_id,approved_at").single();
  return error ? failure(error.message, 409) : json({ row: data }, 201);
}
