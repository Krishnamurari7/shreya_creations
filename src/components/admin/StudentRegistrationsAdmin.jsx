"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { GLASS, BTN_PRIMARY, BTN_SECONDARY } from "@/lib/ui";
import { cn } from "@/lib/utils";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { downloadAdmissionFormPdf } from "@/lib/admission-form-pdf";

const STATUSES = ["pending", "reviewed", "admitted", "rejected"];
const REGISTRATION_COLUMNS = "id,created_at,updated_at,name,guardian_name,date_of_birth,gender,phone,whatsapp_phone,email,locale,source_page,status,admission_number,is_read,notes";
const CSV_COLUMNS = ["created_at", "name", "guardian_name", "date_of_birth", "gender", "phone", "whatsapp_phone", "email", "status", "admission_number", "is_read", "notes"];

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
  const [filterStatus, setFilterStatus] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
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

  const filtered = useMemo(() => rows.filter((row) => {
    if (filterStatus && row.status !== filterStatus) return false;
    if (filterFrom && String(row.created_at).slice(0, 10) < filterFrom) return false;
    return true;
  }), [rows, filterStatus, filterFrom]);
  const unread = rows.filter((row) => !row.is_read).length;

  const saveField = async (row, fields) => {
    const supabase = createClient();
    const { error } = await supabase.from("student_registrations")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    if (error) showToast(error.message);
    else {
      setRows((previous) => previous.map((item) => item.id === row.id ? { ...item, ...fields } : item));
      showToast("Saved");
    }
  };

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
    const lines = [CSV_COLUMNS.join(","), ...filtered.map((row) => CSV_COLUMNS.map((key) => csvCell(row[key])).join(","))];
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
    <AdminPageHeader title="Student registrations" subtitle={`${unread} unread · ${rows.length} total submissions`}
      action={<button type="button" onClick={exportCsv} className={BTN_SECONDARY}>Export CSV</button>} />

    {toast && <div className="mb-4 rounded-xl border border-orange/30 bg-orange/10 px-4 py-2 text-sm text-orange-light" role="status">{toast}</div>}

    <div className={cn(GLASS, "mb-4 flex flex-wrap gap-3 rounded-2xl p-4")}>
      <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="admin-input max-w-[10rem]" aria-label="Filter by status">
        <option value="">All statuses</option>
        {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
      </select>
      <input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} className="admin-input max-w-[11rem]" aria-label="From date" />
      <button type="button" onClick={() => { setFilterStatus(""); setFilterFrom(""); }} className={BTN_SECONDARY}>Clear filters</button>
    </div>

    {loading ? <p className="admin-muted">Loading…</p> : filtered.length === 0 ? <p className="admin-muted">No student registrations yet.</p> :
      <ul className="space-y-3 sm:space-y-4">{filtered.map((row) => {
        const phone = phoneDigits(row.phone);
        const whatsapp = phoneDigits(row.whatsapp_phone || row.phone);
        return <li key={row.id} className={cn(GLASS, "rounded-2xl p-4 sm:p-5", !row.is_read && "border-orange/40")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="admin-inquiry-meta"><span className="font-medium">{row.name}</span><span>{new Date(row.created_at).toLocaleString("en-IN")}</span></div>
              <div className="admin-muted mt-1 flex flex-wrap gap-2 text-xs">
                <span className="uppercase tracking-wider">{row.status || "pending"}</span>
                {row.admission_number && <span>Adm: {row.admission_number}</span>}
                {!row.is_read && <span className="text-orange">Unread</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => downloadPdf(row)} disabled={pdfBusyId === row.id} className={BTN_PRIMARY}>{pdfBusyId === row.id ? "Preparing…" : "Download PDF"}</button>
              {phone && <a href={`tel:+${phone}`} className={BTN_SECONDARY}>Call</a>}
              {whatsapp && <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>WhatsApp</a>}
              <button type="button" onClick={() => saveField(row, { is_read: !row.is_read })} className={BTN_SECONDARY}>{row.is_read ? "Mark unread" : "Mark read"}</button>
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

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs uppercase tracking-wider text-gold/80">Status
              <select className="admin-input mt-1 w-full" value={row.status || "pending"} onChange={(e) => saveField(row, { status: e.target.value })}>
                {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>
            <label className="text-xs uppercase tracking-wider text-gold/80">Admission number
              <input className="admin-input mt-1 w-full" defaultValue={row.admission_number || ""} onBlur={(e) => { if ((row.admission_number || "") !== e.target.value) saveField(row, { admission_number: e.target.value || null }); }} placeholder="e.g. SC-2026-042" />
            </label>
          </div>
          <label className="mt-3 block text-xs uppercase tracking-wider text-gold/80">Notes
            <textarea className="admin-input mt-1 w-full" rows={2} defaultValue={row.notes || ""} onBlur={(e) => { if ((row.notes || "") !== e.target.value) saveField(row, { notes: e.target.value }); }} placeholder="Internal notes…" />
          </label>
        </li>;
      })}</ul>}
  </div>;
}
