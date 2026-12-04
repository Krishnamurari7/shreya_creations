"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { GLASS, BTN_PRIMARY, BTN_SECONDARY } from "@/lib/ui";
import { cn } from "@/lib/utils";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { downloadAdmissionFormPdf } from "@/lib/admission-form-pdf";

const REGISTRATION_COLUMNS = "id,created_at,name,guardian_name,date_of_birth,gender,phone,whatsapp_phone,email";
const CSV_COLUMNS = ["name", "guardian_name", "date_of_birth", "gender", "phone", "whatsapp_phone", "email"];

function phoneDigits(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.length === 10 ? `91${digits}` : digits;
}

function formatDate(value) {
  if (!value) return "—";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const [year, month, day] = raw.slice(0, 10).split("-");
    return `${day}/${month}/${year}`;
  }
  return raw;
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function Detail({ label, value }) {
  return <p className="break-words"><span className="text-gold/70">{label}: </span>{value || "—"}</p>;
}

export default function StudentRegistrationsAdmin() {
  const configured = isSupabaseConfigured();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [pdfBusyId, setPdfBusyId] = useState("");

  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  };

  const load = useCallback(async () => {
    if (!configured) { setLoading(false); return; }
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase.from("student_registrations")
      .select(REGISTRATION_COLUMNS)
      .order("created_at", { ascending: false });
    if (error) showToast(error.message);
    else setRows(data || []);
    setLoading(false);
  }, [configured]);

  useEffect(() => { load(); }, [load]);


  const downloadPdf = async (row) => {
    try {
      setPdfBusyId(row.id);
      await downloadAdmissionFormPdf(row);
    } catch (error) {
      showToast(error?.message || "Could not create PDF");
    } finally {
      setPdfBusyId("");
    }
  };

  const exportCsv = () => {
    const lines = [CSV_COLUMNS.join(","), ...rows.map((row) => CSV_COLUMNS.map((key) => csvCell(row[key])).join(","))];
    const blob = new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `student-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!configured) return <div>
    <AdminPageHeader title="Student registrations" />
    <div className={cn(GLASS, "rounded-2xl border border-marigold/30 p-5 text-sm text-marigold")}>
      Connect Supabase to view submissions.
    </div>
  </div>;

  return <div>
    <AdminPageHeader title="Student registrations" subtitle={`${rows.length} total submissions`}
      action={<button type="button" onClick={exportCsv} className={BTN_SECONDARY}>Export CSV</button>} />

    {toast && <div className="mb-4 rounded-xl border border-orange/30 bg-orange/10 px-4 py-2 text-sm text-orange-light" role="status">{toast}</div>}

    {loading ? <p className="admin-muted">Loading…</p> : rows.length === 0 ? <p className="admin-muted">No student registrations yet.</p> :
      <ul className="space-y-3 sm:space-y-4">{rows.map((row) => {
        const phone = phoneDigits(row.phone);
        const whatsapp = phoneDigits(row.whatsapp_phone || row.phone);
        return <li key={row.id} className={cn(GLASS, "rounded-2xl p-4 sm:p-5")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="admin-inquiry-meta"><span className="font-medium">{row.name}</span><span>{new Date(row.created_at).toLocaleString("en-IN")}</span></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => downloadPdf(row)} disabled={pdfBusyId === row.id} className={BTN_PRIMARY}>{pdfBusyId === row.id ? "Preparing…" : "Download PDF"}</button>
              {phone && <a href={`tel:+${phone}`} className={BTN_SECONDARY}>Call</a>}
              {whatsapp && <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>WhatsApp</a>}
            </div>
          </div>

          <div className="mt-4 grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
            <Detail label="Student Name (In Capital)" value={row.name} />
            <Detail label="Father / Husband / Guardian Name" value={row.guardian_name} />
            <Detail label="Date of Birth" value={formatDate(row.date_of_birth)} />
            <Detail label="Gender" value={row.gender ? row.gender[0].toUpperCase() + row.gender.slice(1) : null} />
            <Detail label="Mobile Number" value={row.phone} />
            <Detail label="WhatsApp Number" value={row.whatsapp_phone} />
            <Detail label="Email ID" value={row.email} />
          </div>

        </li>;
      })}</ul>}
  </div>;
}
