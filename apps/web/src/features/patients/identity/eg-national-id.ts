/**
 * Egyptian National ID, structure only. FORMAT CHECK, NOT GOVERNMENT VERIFICATION: it proves nothing about who holds the number, and the 14th digit
 * (check digit) is not verified. Mirrors @kiorly/patient-identity (century digit, a real calendar date not in the future, a known governorate code,
 * digit 13 odd = male). The server does the authoritative check on save; this only lets the form show what the number encodes.
 */
export type DecodedNationalId = { birthDate: string; sex: "male" | "female"; governorateCode: string; governorateEn: string; governorateAr: string };

const GOV: Record<string, [string, string]> = {
  "01": ["Cairo", "القاهرة"], "02": ["Alexandria", "الإسكندرية"], "03": ["Port Said", "بورسعيد"], "04": ["Suez", "السويس"],
  "11": ["Damietta", "دمياط"], "12": ["Dakahlia", "الدقهلية"], "13": ["Sharqia", "الشرقية"], "14": ["Qalyubia", "القليوبية"],
  "15": ["Kafr El Sheikh", "كفر الشيخ"], "16": ["Gharbia", "الغربية"], "17": ["Monufia", "المنوفية"], "18": ["Beheira", "البحيرة"],
  "19": ["Ismailia", "الإسماعيلية"], "21": ["Giza", "الجيزة"], "22": ["Beni Suef", "بني سويف"], "23": ["Fayoum", "الفيوم"],
  "24": ["Minya", "المنيا"], "25": ["Asyut", "أسيوط"], "26": ["Sohag", "سوهاج"], "27": ["Qena", "قنا"], "28": ["Aswan", "أسوان"],
  "29": ["Luxor", "الأقصر"], "31": ["Red Sea", "البحر الأحمر"], "32": ["New Valley", "الوادي الجديد"], "33": ["Matrouh", "مطروح"],
  "34": ["North Sinai", "شمال سيناء"], "35": ["South Sinai", "جنوب سيناء"], "88": ["Born abroad", "مولود بالخارج"],
};

const toAscii = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

export function nationalIdDigits(raw: string): string {
  return toAscii(raw).replace(/[\s\-.]/g, "");
}

export function decodeEgyptianNationalId(raw: string, now: Date = new Date()): DecodedNationalId | null {
  const v = nationalIdDigits(raw);
  if (!/^\d{14}$/.test(v)) return null;
  const base = v[0] === "2" ? 1900 : v[0] === "3" ? 2000 : null;
  if (base === null) return null;
  const y = base + Number(v.slice(1, 3)), m = Number(v.slice(3, 5)), d = Number(v.slice(5, 7));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (dt.getTime() > now.getTime()) return null;
  const gov = GOV[v.slice(7, 9)];
  if (!gov) return null;
  return {
    birthDate: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    sex: Number(v[12]) % 2 === 1 ? "male" : "female",
    governorateCode: v.slice(7, 9),
    governorateEn: gov[0],
    governorateAr: gov[1],
  };
}
