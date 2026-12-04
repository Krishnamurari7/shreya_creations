import { jsPDF } from "jspdf";

const INK = [46, 30, 22];
const ORANGE = [196, 75, 12];
const MUTED = [105, 82, 68];

function formatDate(value) {
  if (!value) return "";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const [year, month, day] = raw.slice(0, 10).split("-");
    return `${day}/${month}/${year}`;
  }
  return raw;
}

function field(doc, x, y, width, label, value) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(label, x, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  const text = String(value || "—").trim() || "—";
  const lines = doc.splitTextToSize(text, width - 3);
  doc.text(lines, x, y + 7);
  const height = Math.max(18, 9 + lines.length * 5);
  doc.setDrawColor(228, 211, 196);
  doc.line(x, y + height - 2, x + width, y + height - 2);
  return y + height + 7;
}

/** Download a student-details PDF containing the seven fields on the public form. */
export async function downloadAdmissionFormPdf(row = {}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const margin = 22;
  const pageWidth = doc.internal.pageSize.getWidth();
  const width = pageWidth - margin * 2;
  const half = (width - 10) / 2;

  doc.setFillColor(...ORANGE);
  doc.rect(0, 0, pageWidth, 5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...ORANGE);
  doc.text("SHREYA CREATION", margin, 26);
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  doc.text("STUDENT DETAILS", margin, 37);
  doc.setDrawColor(...ORANGE);
  doc.line(margin, 41, pageWidth - margin, 41);

  let y = 54;
  y = field(doc, margin, y, width, "Student Name (In Capital)", row.name);
  y = field(doc, margin, y, width, "Father / Husband / Guardian Name", row.guardian_name);
  const dobEnd = field(doc, margin, y, half, "Date of Birth (DD/MM/YYYY)", formatDate(row.date_of_birth));
  const genderEnd = field(doc, margin + half + 10, y, half, "Gender", row.gender ? row.gender[0].toUpperCase() + row.gender.slice(1) : "");
  y = Math.max(dobEnd, genderEnd);
  const mobileEnd = field(doc, margin, y, half, "Mobile Number", row.phone);
  const whatsappEnd = field(doc, margin + half + 10, y, half, "WhatsApp Number", row.whatsapp_phone);
  y = Math.max(mobileEnd, whatsappEnd);
  field(doc, margin, y, width, "Email ID", row.email);

  const suffix = String(row.id || "registration").slice(0, 8);
  doc.save(`student-details-${suffix}.pdf`);
}
