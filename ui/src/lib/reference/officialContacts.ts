/**
 * Reference database of OFFICIAL contact points: the POSITIVE samples. Every entry was checked on the
 * organisation's own website (or ch.ch) on 2026-12-04; re-check before relying on them. Max 100 records.
 *
 * Why these: TCS itself; the Swiss authorities; the brands the Swiss NCSC names as most abused in
 * phishing (Swiss Post, SwissPass, Swisscom, SBB, TWINT) plus other banks, retailers and classifieds
 * sites Swiss scams copy; and the brands Check Point found most impersonated worldwide in 2026.
 *
 * Domains are registered domains: "post.ch" also covers www.post.ch and service.post.ch, but NOT
 * look-alikes such as post-ch.example or post.ch.login.example. Phone numbers are E.164.
 *
 * `user_content`: anyone can publish on this platform (forms, shared files, pages, payment requests),
 * so a link there is NOT evidence that a message is genuine. Such entries never let a check pass.
 * Emergency short codes (112, 117, 118, 144, 145, 1414) are left out: free text cannot be matched to
 * them reliably.
 */
export interface OfficialEntry {
  type: "domain" | "phone";
  /** Registered domain, or E.164 phone number. */
  value: string;
  org: string;
  description: string;
  source_url: string;
  user_content?: boolean;
}

const TCS_CONTACT = "https://www.tcs.ch/de/kontakt-fragen/";
const TCS_EMERGENCY = "https://www.tcs.ch/de/kontakt-fragen/notruf-schaden/";
const NCSC = "https://www.ncsc.admin.ch/ncsc/en/home/aktuell/im-fokus/2025/antiphishing2024.html";
const NCSC_CLASSIFIEDS = "https://www.ncsc.admin.ch/ncsc/en/home/aktuell/im-fokus/2025/wochenrueckblick_14.html";
const CHECKPOINT = "https://blog.checkpoint.com/security/inside-the-q3-2026-brand-phishing-report-microsoft-now-accounts-for-one-in-three-brand-impersonation";
const CHECKPOINT_Q1 = "https://itbrief.com.au/story/microsoft-tops-phishing-brand-rankings-in-first-quarter";
const CH_EMERGENCY = "https://www.ch.ch/en/safety-and-justice/emergencies-and-danger";

const d = (value: string, org: string, description: string, source_url: string, user_content = false): OfficialEntry => ({
  type: "domain", value, org, description, source_url, ...(user_content ? { user_content } : {}),
});
const p = (value: string, org: string, description: string, source_url: string): OfficialEntry => ({
  type: "phone", value, org, description, source_url,
});

export const OFFICIAL_CONTACTS: OfficialEntry[] = [
  // ---- TCS (12)
  d("tcs.ch", "TCS", "TCS main website (also s.tcs.ch, club.tcs.ch)", TCS_CONTACT),
  d("tcs-mymed.ch", "TCS", "TCS MyMed", TCS_CONTACT),
  d("lex4you.ch", "TCS", "TCS lex4you", TCS_CONTACT),
  d("clubshop.ch", "TCS", "TCS Clubshop", TCS_CONTACT),
  p("+41800140140", "TCS", "TCS Patrol: breakdown or accident in Switzerland, 24/7", TCS_CONTACT),
  p("+41588272727", "TCS", "TCS customer service, Mon–Fri 8:00–17:00", TCS_CONTACT),
  p("+41588275500", "TCS", "TCS customer service on WhatsApp", TCS_CONTACT),
  p("+41800801000", "TCS", "TCS vehicle insurance, Mon–Fri 8:00–17:00", TCS_CONTACT),
  p("+41588272220", "TCS", "ETI emergency centre: breakdown or urgent help abroad", TCS_EMERGENCY),
  p("+41588276655", "TCS", "ETI telephone interpreter service", TCS_EMERGENCY),
  p("+41800201201", "TCS", "TCS Home: emergency home repairs", TCS_EMERGENCY),
  p("+41588276332", "TCS", "TCS Cyber-Schutzbrief technical support", TCS_EMERGENCY),

  // ---- Swiss authorities and services (domains: 26)
  d("admin.ch", "Swiss Confederation", "Federal administration (incl. NCSC/BACS, customs BAZG, tax ESTV)", "https://www.admin.ch"),
  d("ch.ch", "Swiss authorities", "Official portal of the Swiss authorities", CH_EMERGENCY),
  d("antiphishing.ch", "NCSC / BACS", "Federal phishing reporting site", "https://www.antiphishing.ch"),
  d("post.ch", "Swiss Post", "Swiss Post (most abused brand in 2023)", NCSC),
  d("swisspost.ch", "Swiss Post", "Swiss Post (international site)", NCSC),
  d("postfinance.ch", "PostFinance", "PostFinance", "https://www.postfinance.ch/en/support.html"),
  d("swissid.ch", "SwissSign / Swiss Post", "SwissID sign-in", "https://www.swissid.ch"),
  d("sbb.ch", "SBB", "Swiss Federal Railways", NCSC),
  d("swisspass.ch", "Alliance SwissPass", "SwissPass (most abused brand in 2024)", NCSC),
  d("swisscom.ch", "Swisscom", "Swisscom", NCSC),
  d("twint.ch", "TWINT", "TWINT payment app", "https://www.ncsc.admin.ch/ncsc/en/home/aktuell/im-fokus/2023/wochenrueckblick_28.html"),
  d("sunrise.ch", "Sunrise", "Sunrise", "https://www.sunrise.ch"),
  d("salt.ch", "Salt", "Salt Mobile", "https://www.salt.ch"),
  d("ubs.com", "UBS", "UBS", "https://www.ubs.com"),
  d("raiffeisen.ch", "Raiffeisen", "Raiffeisen Switzerland", "https://www.raiffeisen.ch"),
  d("zkb.ch", "Zürcher Kantonalbank", "Zürcher Kantonalbank", "https://www.zkb.ch"),
  d("viseca.ch", "Viseca", "Viseca card issuer", "https://www.viseca.ch"),
  d("serafe.ch", "Serafe", "Radio and TV licence fee collection", "https://www.serafe.ch"),
  d("rega.ch", "Rega", "Swiss Air-Rescue", "https://www.rega.ch"),
  d("migros.ch", "Migros", "Migros", "https://www.migros.ch"),
  d("coop.ch", "Coop", "Coop", "https://www.coop.ch"),
  d("galaxus.ch", "Galaxus", "Galaxus online shop (named in the TCS brief)", "https://www.galaxus.ch"),
  d("digitec.ch", "Digitec", "Digitec online shop", "https://www.digitec.ch"),
  d("ricardo.ch", "Ricardo", "Ricardo marketplace (sellers publish listings)", NCSC_CLASSIFIEDS, true),
  d("tutti.ch", "tutti.ch", "tutti.ch classifieds (users publish ads)", NCSC_CLASSIFIEDS, true),
  d("anibis.ch", "anibis.ch", "anibis.ch classifieds (users publish ads)", NCSC_CLASSIFIEDS, true),

  // ---- Swiss service numbers (9), each from the organisation's own page or ch.ch
  p("+41848888888", "Swiss Post", "Swiss Post contact centre", "https://www.post.ch/en/help-and-contact/general-enquiries"),
  p("+41848446688", "SBB", "SBB contact centre, 24/7", "https://www.sbb.ch/en/meta/contacts.html"),
  p("+41800117117", "SBB", "SBB Transport Police", CH_EMERGENCY),
  p("+41800007102", "SBB", "SBB Transport Police / Contact Center Handicap", "https://www.sbb.ch/en/meta/contacts.html"),
  p("+41800800800", "Swisscom", "Swisscom customer service", "https://www.swisscom.ch/en/about/news/news/neue-kontaktmoeglichkeiten-im-kundendienst.html"),
  p("+41800055055", "Swisscom", "Swisscom SME customer service", "https://www.swisscom.ch/en/about/news/news/neue-kontaktmoeglichkeiten-im-kundendienst.html"),
  p("+41848888700", "PostFinance", "PostFinance phone service", "https://postfinance.ch/en/private/paying-saving/product-overview.html"),
  p("+41800247365", "FDFA", "FDFA helpline (consular services)", CH_EMERGENCY),
  p("+41584653333", "FDFA", "FDFA helpline (consular services)", CH_EMERGENCY),

  // ---- Most impersonated brands worldwide, Check Point 2026 (21)
  d("microsoft.com", "Microsoft", "Microsoft (most impersonated brand, 33% in Q3 2026)", CHECKPOINT),
  d("office.com", "Microsoft", "Microsoft 365 (forms and files are user content)", CHECKPOINT, true),
  d("live.com", "Microsoft", "Outlook / OneDrive (shared files are user content)", CHECKPOINT, true),
  d("apple.com", "Apple", "Apple", CHECKPOINT),
  d("icloud.com", "Apple", "iCloud (shared links are user content)", CHECKPOINT, true),
  d("google.com", "Google", "Google (Docs, Forms, Sites are user content)", CHECKPOINT, true),
  d("youtube.com", "Google", "YouTube (videos are user content)", CHECKPOINT, true),
  d("linkedin.com", "LinkedIn", "LinkedIn (posts and messages are user content)", CHECKPOINT, true),
  d("amazon.com", "Amazon", "Amazon", CHECKPOINT),
  d("dropbox.com", "Dropbox", "Dropbox (shared files are user content)", CHECKPOINT, true),
  d("facebook.com", "Meta", "Facebook (pages are user content)", CHECKPOINT_Q1, true),
  d("instagram.com", "Meta", "Instagram (profiles are user content)", CHECKPOINT_Q1, true),
  d("whatsapp.com", "Meta", "WhatsApp (channels and links are user content)", CHECKPOINT_Q1, true),
  d("tesla.com", "Tesla", "Tesla", CHECKPOINT_Q1),
  d("netflix.com", "Netflix", "Netflix", "https://guard.io/blog/top-imitated-brands-phishing-q2-2026"),
  d("steampowered.com", "Valve", "Steam", "https://guard.io/blog/top-imitated-brands-phishing-q2-2026"),
  d("paypal.com", "PayPal", "PayPal (payment requests can be sent by anyone)", "https://www.paypal.com", true),
  d("openai.com", "OpenAI", "OpenAI (ChatGPT entered the top 10 in Q2 2026)", "https://www.helpnetsecurity.com/2026/07/27/check-point-brand-phishing-trends-report/"),
  d("chatgpt.com", "OpenAI", "ChatGPT (shared chats are user content)", "https://www.helpnetsecurity.com/2026/07/27/check-point-brand-phishing-trends-report/", true),
  d("booking.com", "Booking.com", "Booking.com (named in the TCS brief; host messages are user content)", "https://www.booking.com", true),
  d("dhl.com", "DHL", "DHL parcel service", "https://www.dhl.com"),
];

export const keyId = (type: "domain" | "phone", value: string) => `${type}:${value}`;

/** Key ids ("domain:tcs.ch", "phone:+41800140140") of every official entry. */
export const OFFICIAL_KEYS: ReadonlySet<string> = new Set(OFFICIAL_CONTACTS.map((e) => keyId(e.type, e.value)));

/** Official entries that can vouch for a message: brand-owned, not open to user content. */
export const PASS_KEYS: ReadonlySet<string> = new Set(
  OFFICIAL_CONTACTS.filter((e) => !e.user_content).map((e) => keyId(e.type, e.value)),
);

export const officialEntry = (id: string) => OFFICIAL_CONTACTS.find((e) => keyId(e.type, e.value) === id);
