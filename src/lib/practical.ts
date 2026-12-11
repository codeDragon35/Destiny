/**
 * Before-you-go facts per country, keyed by ISO 3166-1 alpha-2.
 *
 * Same rule as seeded collectibles: only facts that are stable and verifiable.
 * Visa rules change often and depend on nationality, so this never states
 * them — it links the official government source instead. Anything uncertain
 * is left out rather than approximated: a wrong emergency number is worse
 * than none.
 */
export type PracticalInfo = {
  currency: string;
  emergency: { label: string; number: string }[];
  plugs: string;
  drives: "left" | "right";
  visa: { label: string; url: string };
  tips: string[];
};

const PRACTICAL: Record<string, PracticalInfo> = {
  IN: {
    currency: "Indian rupee (₹, INR). UPI and cards are widely taken in cities; carry cash for hill towns and small vendors.",
    emergency: [{ label: "All emergencies", number: "112" }],
    plugs: "Types C, D and M · 230V",
    drives: "left",
    visa: { label: "Indian e-Visa (Government of India)", url: "https://indianvisaonline.gov.in/evisa/" },
    tips: [
      "Remove your shoes before entering temples, gurdwaras and many homes.",
      "Ladakh and parts of the north-east require permits for some areas — check before you travel.",
      "A local SIM needs your passport and visa; buy it in a city, not a remote valley.",
    ],
  },
  CN: {
    currency: "Renminbi (¥, CNY). Mobile payment (Alipay, WeChat Pay) dominates; both now accept many foreign cards.",
    emergency: [
      { label: "Police", number: "110" },
      { label: "Ambulance", number: "120" },
      { label: "Fire", number: "119" },
    ],
    plugs: "Types A, C and I · 220V",
    drives: "right",
    visa: { label: "Chinese Visa Application Service Center", url: "https://www.visaforchina.cn/" },
    tips: [
      "Many Google and Western messaging services are not reachable — set up offline maps before you arrive.",
      "Carry your passport: it is needed for train tickets and hotel check-in.",
    ],
  },
  JP: {
    currency: "Japanese yen (¥, JPY). Cards are common in cities; smaller shops and shrines may be cash only.",
    emergency: [
      { label: "Police", number: "110" },
      { label: "Ambulance and fire", number: "119" },
    ],
    plugs: "Types A and B · 100V",
    drives: "left",
    visa: { label: "Ministry of Foreign Affairs of Japan — visas", url: "https://www.mofa.go.jp/j_info/visit/visa/index.html" },
    tips: [
      "Tipping is not customary and can cause confusion.",
      "A rechargeable IC card (Suica, PASMO, ICOCA) covers most trains, buses and convenience stores.",
    ],
  },
  IT: {
    currency: "Euro (€, EUR). Cards are widely accepted; restaurants may add a cover charge (coperto).",
    emergency: [{ label: "All emergencies", number: "112" }],
    plugs: "Types C, F and L · 230V",
    drives: "right",
    visa: { label: "Visa for Italy (Ministry of Foreign Affairs)", url: "https://vistoperitalia.esteri.it/" },
    tips: [
      "Validate paper regional train tickets in the machines before boarding.",
      "Churches expect covered shoulders and knees.",
    ],
  },
};

export function practicalInfoFor(countryCode: string | null | undefined): PracticalInfo | null {
  return (countryCode && PRACTICAL[countryCode.toUpperCase()]) || null;
}
