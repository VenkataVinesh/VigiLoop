/**
 * Official Touring Club Suisse (TCS) contact points: the POSITIVE samples of the key-information
 * database. Copied by hand from TCS's own contact pages on 2026-12-04; re-check before relying on them.
 *
 *   https://www.tcs.ch/de/kontakt-fragen/
 *   https://www.tcs.ch/de/kontakt-fragen/notruf-schaden/
 *
 * Domains are registered domains: "tcs.ch" also covers s.tcs.ch and club.tcs.ch, but NOT look-alikes
 * such as tcs-ch.example or tcs.ch.login.example. Phone numbers are in E.164 form.
 */
export interface OfficialEntry {
  type: "domain" | "phone";
  /** Registered domain, or E.164 phone number. */
  value: string;
  description: string;
  source_url: string;
}

const CONTACT = "https://www.tcs.ch/de/kontakt-fragen/";
const EMERGENCY = "https://www.tcs.ch/de/kontakt-fragen/notruf-schaden/";

export const TCS_OFFICIAL: OfficialEntry[] = [
  { type: "domain", value: "tcs.ch", description: "TCS main website (also s.tcs.ch, club.tcs.ch)", source_url: CONTACT },
  { type: "domain", value: "tcs-mymed.ch", description: "TCS MyMed", source_url: CONTACT },
  { type: "domain", value: "lex4you.ch", description: "TCS lex4you", source_url: CONTACT },
  { type: "domain", value: "clubshop.ch", description: "TCS Clubshop", source_url: CONTACT },
  { type: "phone", value: "+41800140140", description: "TCS Patrol: breakdown or accident in Switzerland, 24/7", source_url: CONTACT },
  { type: "phone", value: "+41588272727", description: "TCS customer service, Mon–Fri 8:00–17:00", source_url: CONTACT },
  { type: "phone", value: "+41588275500", description: "TCS customer service on WhatsApp", source_url: CONTACT },
  { type: "phone", value: "+41800801000", description: "TCS vehicle insurance, Mon–Fri 8:00–17:00", source_url: CONTACT },
  { type: "phone", value: "+41588272220", description: "ETI emergency centre: breakdown or urgent help abroad", source_url: EMERGENCY },
  { type: "phone", value: "+41588276655", description: "ETI telephone interpreter service", source_url: EMERGENCY },
  { type: "phone", value: "+41800201201", description: "TCS Home: emergency home repairs", source_url: EMERGENCY },
  { type: "phone", value: "+41588276332", description: "TCS Cyber-Schutzbrief technical support", source_url: EMERGENCY },
];

export const keyId = (type: "domain" | "phone", value: string) => `${type}:${value}`;

/** Key ids ("domain:tcs.ch", "phone:+41800140140") of every official entry. */
export const TCS_OFFICIAL_KEYS: ReadonlySet<string> = new Set(TCS_OFFICIAL.map((e) => keyId(e.type, e.value)));
