import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";

const RATE_LIMIT_MS = 60_000;
const RATE_LIMIT_MAX = 5;
const hits = new Map();

// Reject older cached forms so applicants are not told that removed fields were saved.
const registrationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  guardian_name: z.string().max(200).optional().default(""),
  date_of_birth: z.string().max(10).optional().default(""),
  gender: z.enum(["female", "male", "other", ""]).optional().default(""),
  phone: z.string().trim().min(10).max(20),
  whatsapp_phone: z.string().max(20).optional().default(""),
  email: z.union([z.literal(""), z.string().email().max(254)]).optional().default(""),
  locale: z.enum(["en", "hi"]).optional().default("en"),
  source_page: z.string().max(500).optional(),
  website: z.string().optional(),
}).strict();

function validPhone(value) {
  const length = String(value || "").replace(/\D/g, "").length;
  return length >= 10 && length <= 15;
}

function parseDateOfBirth(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  let year, month, day;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dmy) [, day, month, year] = dmy;
  else if (iso) [, year, month, day] = iso;
  else return undefined;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) return undefined;
  if (date.getTime() > Date.now()) return undefined;
  return `${year}-${month}-${day}`;
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

const ALLOWED_ORIGIN_HOSTS = new Set(["shreyacreation.com", "www.shreyacreation.com", "localhost", "127.0.0.1"]);

function isAllowedOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    return ALLOWED_ORIGIN_HOSTS.has(hostname) || hostname.endsWith(".pages.dev") || hostname.endsWith(".workers.dev");
  } catch {
    return false;
  }
}

function isRateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((time) => now - time < RATE_LIMIT_MS);
  if (recent.length >= RATE_LIMIT_MAX) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

/** Public registration endpoint. Supabase anon INSERT remains governed by RLS and column grants. */
export async function POST(request) {
  try {
    if (!isAllowedOrigin(request)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    if (isRateLimited(clientIp(request))) return NextResponse.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });

    const parsed = registrationSchema.safeParse(await request.json());
    if (!parsed.success) {
      const outdatedForm = parsed.error.issues.some((issue) => issue.code === "unrecognized_keys");
      return NextResponse.json({ error: outdatedForm ? "The admission form has changed. Please refresh this page and submit again." : "Invalid submission." }, { status: outdatedForm ? 409 : 400 });
    }
    const data = parsed.data;
    if (data.website?.trim()) return NextResponse.json({ ok: true });
    if (!validPhone(data.phone)) return NextResponse.json({ error: "Please enter a valid mobile number." }, { status: 400 });
    if (data.whatsapp_phone.trim() && !validPhone(data.whatsapp_phone)) return NextResponse.json({ error: "Please enter a valid WhatsApp number." }, { status: 400 });

    const dateOfBirth = parseDateOfBirth(data.date_of_birth);
    if (dateOfBirth === undefined) return NextResponse.json({ error: "Date of birth must be a valid date in DD/MM/YYYY format." }, { status: 400 });
    if (!isSupabaseConfigured()) {
      console.error("registration: Supabase is not configured");
      return NextResponse.json({ error: "Could not save registration. Please try again." }, { status: 500 });
    }

    const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from("student_registrations").insert({
      name: data.name.toUpperCase(),
      guardian_name: data.guardian_name.trim() || null,
      date_of_birth: dateOfBirth,
      gender: data.gender || null,
      phone: data.phone.trim(),
      whatsapp_phone: data.whatsapp_phone.trim() || null,
      email: data.email.trim() || null,
      locale: data.locale,
      source_page: data.source_page?.startsWith("/hi/register") ? "/hi/register" : "/register",
    });

    if (error) {
      console.error("registration insert:", error.message);
      return NextResponse.json({ error: "Could not save registration. Please try again." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, recordedAt: new Date().toISOString() });
  } catch (error) {
    console.error("registration request:", error?.message || error);
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
