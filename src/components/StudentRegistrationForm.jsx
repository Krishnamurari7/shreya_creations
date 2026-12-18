"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { hasAnalyticsConsent, trackLead } from "@/lib/analytics";
import { isSavedStudentRegistration, trackBoutiqueCourseLeadConversion } from "@/lib/registration-conversion.mjs";

const inputClass = "mt-2 block h-11 w-full rounded-lg border border-[#dbcbbd] bg-white px-3 text-sm text-ink shadow-sm outline-none transition focus:border-orange focus:ring-2 focus:ring-orange/20 dark:border-[#725348] dark:bg-[#392b26] dark:text-white";

function Field({ id, label, required = false, children, className = "" }) {
  return <div className={className}>
    <label htmlFor={id} className="block text-sm font-semibold text-[#49382d] dark:text-[#f3e1d3]">
      {label} {required && <span className="text-orange" aria-hidden="true">*</span>}
    </label>
    {children}
  </div>;
}

export default function StudentRegistrationForm({ headingLevel = "h1" }) {
  const { lang } = useLanguage();
  const hi = lang === "hi";
  const [name, setName] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const copy = hi ? {
    title: "प्रवेश फ़ॉर्म",
    section: "छात्र विवरण",
    required: "* ज़रूरी फ़ील्ड",
    name: "छात्र का नाम (बड़े अक्षरों में)",
    guardian: "पिता / पति / अभिभावक का नाम",
    dob: "जन्म तिथि (DD/MM/YYYY)",
    gender: "लिंग",
    female: "महिला",
    male: "पुरुष",
    other: "अन्य",
    phone: "मोबाइल नंबर",
    whatsapp: "व्हाट्सऐप नंबर",
    email: "ईमेल आईडी",
    submit: "विवरण जमा करें",
    saving: "जमा हो रहा है…",
    success: "आपका विवरण जमा हो गया है। हमारी टीम जल्द ही संपर्क करेगी।",
    nameError: "कृपया छात्र का नाम लिखें।",
    phoneError: "कृपया 10 अंकों का सही मोबाइल नंबर लिखें।",
    saveError: "विवरण सेव नहीं हो सका। कृपया फिर कोशिश करें।",
  } : {
    title: "Admission form",
    section: "Student details",
    required: "* Required fields",
    name: "Student Name (In Capital)",
    guardian: "Father / Husband / Guardian Name",
    dob: "Date of Birth (DD/MM/YYYY)",
    gender: "Gender",
    female: "Female",
    male: "Male",
    other: "Other",
    phone: "Mobile Number",
    whatsapp: "WhatsApp Number",
    email: "Email ID",
    submit: "Submit details",
    saving: "Submitting…",
    success: "Your details have been submitted. Our team will contact you soon.",
    nameError: "Please enter the student's name.",
    phoneError: "Please enter a valid 10-digit mobile number.",
    saveError: "Could not save your details. Please try again.",
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim()) { setError(copy.nameError); return; }
    if (phone.replace(/\D/g, "").length < 10) { setError(copy.phoneError); return; }

    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim().toUpperCase(),
          guardian_name: guardianName.trim(),
          date_of_birth: dob.trim(),
          gender,
          phone: phone.trim(),
          whatsapp_phone: whatsapp.trim(),
          email: email.trim(),
          website,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || copy.saveError);
      setSubmitted(true);
      if (isSavedStudentRegistration(result, website)) {
        // A tracking error must not turn a saved registration into a form error.
        try { trackLead("student_registration", { cta_label: "admission_form", source_page: window.location.pathname }); } catch {}
        try {
          trackBoutiqueCourseLeadConversion({
            result,
            honeypot: website,
            consent: hasAnalyticsConsent(),
            location: window.location,
            gtag: window.gtag,
          });
        } catch {}
      }
    } catch (err) {
      setError(err?.message || copy.saveError);
    } finally {
      setSaving(false);
    }
  };

  const Heading = headingLevel === "h2" ? "h2" : "h1";

  return <div data-form-version="student-seven-fields-2027" className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-orange/15 bg-white shadow-[0_18px_60px_rgba(89,45,17,0.1)] dark:border-orange/25 dark:bg-[#241c1a]">
    <div className="border-b border-orange/10 bg-[#fff9f1] px-5 py-5 dark:bg-[#30221d] sm:px-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange">Shreya Creation</p>
      <Heading className="mt-1 text-2xl font-bold text-ink sm:text-3xl">{copy.title}</Heading>
    </div>

    {submitted ? <div className="px-5 py-10 text-center sm:px-8" role="status">
      <p className="text-lg font-semibold text-ink">{copy.success}</p>
    </div> : <form onSubmit={submit} className="px-5 py-7 sm:px-8 sm:py-9" noValidate>
      <div className="absolute left-[-9999px] top-auto" aria-hidden="true">
        <label htmlFor="reg-website">Website</label>
        <input id="reg-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-2 border-b border-orange/20 pb-3">
        <h2 className="text-base font-bold uppercase tracking-[0.04em] text-orange">{copy.section}</h2>
        <span className="text-xs text-[#806a5c] dark:text-[#d6c4b7]">{copy.required}</span>
      </div>

      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        <Field id="reg-name" label={copy.name} required>
          <input id="reg-name" className={inputClass} type="text" value={name} onChange={(e) => setName(e.target.value.toUpperCase())} autoComplete="name" maxLength={200} required />
        </Field>
        <Field id="reg-guardian" label={copy.guardian}>
          <input id="reg-guardian" className={inputClass} type="text" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} maxLength={200} />
        </Field>
        <Field id="reg-dob" label={copy.dob}>
          <input id="reg-dob" className={inputClass} type="text" value={dob} onChange={(e) => setDob(e.target.value)} inputMode="numeric" placeholder="DD/MM/YYYY" maxLength={10} autoComplete="bday" />
        </Field>
        <fieldset>
          <legend className="text-sm font-semibold text-[#49382d] dark:text-[#f3e1d3]">{copy.gender}</legend>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            {[["female", copy.female], ["male", copy.male], ["other", copy.other]].map(([value, label]) => <label key={value} className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="radio" name="gender" value={value} checked={gender === value} onChange={() => setGender(value)} className="h-4 w-4 accent-orange" />
              {label}
            </label>)}
          </div>
        </fieldset>
        <Field id="reg-phone" label={copy.phone} required>
          <input id="reg-phone" className={inputClass} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" maxLength={20} required />
        </Field>
        <Field id="reg-wa" label={copy.whatsapp}>
          <input id="reg-wa" className={inputClass} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={20} />
        </Field>
        <Field id="reg-email" label={copy.email} className="sm:col-span-2">
          <input id="reg-email" className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} />
        </Field>
      </div>

      {error && <p className="mt-5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      <div className="mt-8 flex justify-end">
        <button type="submit" disabled={saving} className="w-full rounded-full bg-orange px-7 py-3 text-sm font-bold text-white transition hover:bg-orange-dark disabled:cursor-wait disabled:opacity-60 sm:w-auto">
          {saving ? copy.saving : copy.submit}
        </button>
      </div>
    </form>}
  </div>;
}
