/* Lead form checks: phone numbers for every country, the name tidy-up and the email check.
   Plain script, loaded after /assets/phone-lib.js and before the page's own. */

// Phone numbers for EVERY country, using Google's libphonenumber (the same data GHL's booking calendar checks
// against, so a number accepted here is never "Invalid phone number" there). The library is /assets/phone-lib.js,
// loaded just before this file. US is the default. A typed "+44…" or "0044…" switches to that country, and a
// leading trunk "0" ("07400…") is understood.
const LPN = window.LPN;
const regionName = (() => { try { const d = new Intl.DisplayNames(["en"], { type: "region" }); return c => d.of(c) || c; } catch (e) { return c => c; } })();
const flagOf = c => String.fromCodePoint(...[...c].map(ch => 127397 + ch.charCodeAt(0)));
const TOP_COUNTRIES = ["US", "CA", "GB", "AU", "DE", "AE"];
// [{ c: "SE", code: "46", name: "Sweden", flag: "🇸🇪" }, …]: popular ones first, then A–Z.
const COUNTRIES = (() => {
  const all = LPN.getCountries().map(c => ({ c, code: LPN.getCountryCallingCode(c), name: regionName(c), flag: flagOf(c) }));
  const top = TOP_COUNTRIES.map(c => all.find(x => x.c === c)).filter(Boolean);
  return [...top, ...all.filter(x => !TOP_COUNTRIES.includes(x.c)).sort((a, b) => a.name.localeCompare(b.name))];
})();
const countryInfo = c => COUNTRIES.find(x => x.c === c) || COUNTRIES[0];

// Reads a typed phone number for the selected country: → { ok, e164: "+12015550123", national, country }.
function readPhone(raw, country) {
  let text = String(raw).trim().replace(/^00/, "+");
  if (!text.startsWith("+") && country !== "US" && country !== "CA") text = text.replace(/^\D*0/, "");   // trunk 0
  const p = LPN.parse(text, country);
  if (!p) return { ok: false, e164: "", national: text.replace(/\D/g, ""), country };
  const c = p.country || (text.startsWith("+") ? country : country);
  return { ok: p.isValid(), e164: p.number, national: p.nationalNumber, country: c };
}

// The number in the country's usual layout, e.g. (512) 312-3122, 07400 123456, 070 123 45 67.
function formatPhone(national, country) {
  const p = LPN.parse(String(national), country);
  return p ? p.formatNational() : String(national);
}
// Formats while typing: "5123123122" → "(512) 312-3122".
function formatTyping(raw, country) {
  if (/^\s*(\+|00)/.test(raw)) return raw;
  return new LPN.AsYouType(country).input(String(raw).replace(/[^\d]/g, ""));
}
// An example number for the error message and the placeholder: "like (201) 555-0123".
function phoneHint(country) {
  const ex = LPN.example(country);
  return ex ? "like " + ex.formatNational() : "with your area code";
}

// "jordan lee" or "JORDAN LEE" → "Jordan Lee", so emails say "Hey Jordan". Names typed with their own
// capitals ("McKenzie", "de la Cruz") are left exactly as typed.
function tidyName(raw) {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name !== name.toLowerCase() && name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());
}

const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
