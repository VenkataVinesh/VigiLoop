/**
 * SYNTHETIC demo messages — written by the team, not real scam samples.
 * Links use the reserved `.example` TLD (RFC 2606) and the 203.0.113.0/24 documentation
 * range (RFC 5737), so nothing here points at a real website.
 *
 * Demo story (PROJECT_CONTEXT.md §C):
 *   1–3  related parcel-fee messages in three languages → report each → candidate campaign
 *   4    a differently worded message (new domain, French) → matches the APPROVED warning
 *   5    a legitimate-looking delivery notice → must NOT match the warning
 *   6    a separate bank-login phish → shows link warning signs
 *   7    a parcel-fee SMS as a SCREENSHOT: the image is drawn in the browser from this text
 *        (src/lib/demo/syntheticScreenshot.ts) and then read by on-device OCR like any screenshot
 *   8–9  fake TCS messages with a call-back number. Scam numbers use the UK Ofcom range
 *        07700 900000–900999, reserved for drama, so they belong to nobody. Example 9 also quotes
 *        the real TCS patrol number (0800 140 140), which the database knows as official.
 */
import type { SubmissionType } from "@/lib/api/types";

export interface DemoExample {
  id: string;
  label: string;
  type: SubmissionType;
  content: string;
  afterApproval?: boolean;
  /** Render `content` as a synthetic phone screenshot and read it with OCR, instead of filling the text box. */
  asScreenshot?: { sender: string };
  /** Sender shown at the top of the synthetic screenshot. */
  sender?: string;
}

export const DEMO_EXAMPLES: DemoExample[] = [
  {
    id: "parcel-sms-en",
    label: "1 · Parcel fee · SMS · EN",
    type: "sms",
    content:
      "Swiss Parcel: your package could not be delivered. Please pay the CHF 2.95 redelivery fee today: https://parcel-redelivery-ch.example/pay",
  },
  {
    id: "parcel-wa-de",
    label: "2 · Parcel fee · WhatsApp · DE",
    type: "whatsapp_paste",
    content:
      "Ihr Paket wartet im Depot. Bitte zahlen Sie die Zustellgebühr von CHF 3.20 innert 24 Stunden: https://parcel-redelivery-ch.example/de",
  },
  {
    id: "parcel-email-it",
    label: "3 · Parcel fee · Email · IT",
    type: "email",
    content:
      "Gentile cliente, il suo pacco è in attesa. Per la consegna è necessario pagare una tassa di CHF 2.50: http://parcel-redelivery-ch.example/it",
  },
  {
    id: "customs-sms-fr",
    label: "4 · Customs fee · SMS · FR",
    type: "sms",
    content:
      "Douane : des frais de dédouanement de CHF 1.99 sont en attente pour votre colis. Réglez ici : https://ch-colis-douane.example/regler",
    afterApproval: true,
  },
  {
    id: "legit-delivery-en",
    label: "5 · Real-looking delivery notice · SMS · EN",
    type: "sms",
    content:
      "Your parcel 99.00.123456.78901234 will be delivered tomorrow between 10:00 and 13:00. No action is needed. You can follow it in your carrier's official app.",
  },
  {
    id: "bank-email-en",
    label: "6 · Bank login · Email · EN",
    type: "email",
    content:
      "Dear customer, your bank account has been suspended. Log in within 24 hours to verify your account: http://203.0.113.45/secure-login",
  },
  {
    id: "parcel-screenshot-de",
    label: "7 · Parcel fee · Screenshot · DE (synthetic image)",
    type: "screenshot",
    content:
      "Paketdienst: Ihre Sendung konnte nicht zugestellt werden. Bitte bezahlen Sie heute CHF 2.95: https://parcel-redelivery-ch.example/neu",
    asScreenshot: { sender: "Paketdienst" },
  },
  {
    id: "tcs-renewal-sms-de",
    label: "8 · Fake TCS renewal · SMS · DE",
    type: "sms",
    sender: "+44 7700 900412",
    content:
      "TCS: Ihre Mitgliedschaft läuft heute ab. Bezahlen Sie CHF 89 hier: https://tcs-mitglied.example/zahlen oder rufen Sie +44 7700 900412 an.",
  },
  {
    id: "tcs-patrol-call-en",
    label: "9 · Fake TCS patrol caller · Phone call · EN",
    type: "call_description",
    sender: "Call log",
    content:
      "A man said he was from the TCS patrol and asked for my card details to pay a towing fee. His number: +44 7700 900731. He said the TCS number 0800 140 140 was busy.",
  },
];
