"""The fixed tags an agency item can carry, and keyword rules (EN, DE, FR, IT) that apply them without a model.

Apertus may only choose from these lists; anything else it returns is dropped. The rules are the fallback and
the offline path. They are simple keyword matches: easy to fool, and they over-tag general articles.
"""
import re

SCHEMES = {
    "parcel_delivery": r"\bparcels?\b|\bpackages?\b|\bdeliver(?:y|ies)\b|\bshipments?\b|\bpaket\w*|\bsendung\w*|"
                       r"\bzustell\w*|\bcolis\b|\blivraison\w*|\bpacc(?:o|hi)\b|\bspedizion\w*",
    "bank_account": r"\bbank\w*|\be-?banking\b|\bcredit cards?\b|\bkreditkart\w*|\bcarte bancaire\b|\bbanque\w*|"
                    r"\bbanca\b|\bcarta di credito\b|\bconto corrente\b|\btwint\b|\bpostfinance\b",
    "investment_crypto": r"\binvest\w*|\bcrypto\w*|\bkrypto\w*|\bbitcoin\b|\btrading\b|\bgeldanlage\w*|"
                         r"\bplacements?\b|\binvestiment\w*|\bcriptovalut\w*",
    "romance": r"\bromance\b|\bdating\b|\bliebesbetrug\w*|\blove-?scam\w*|\barnaques? aux sentiments\b|"
               r"\btruffa (?:sentimentale|romantica)\b",
    "sextortion": r"\bsextortion\w*|\bsextorsion\w*|\bintimate (?:images|photos)\b|\bnacktbild\w*|\bintime\w* (?:bilder|fotos)\b",
    "fake_authority": r"\b(?:fake|falsche[rns]?|faux|fausses?|fals[ei]|finti)\s+(?:police\w*|polizei\w*|polizist\w*|"
                      r"policiers?|poliziott\w*|beamte\w*|officials?|agents?|fonctionnaires?|funzionari)\b|"
                      r"\bimpersonat\w* (?:police|law enforcement|government|officials?)\b|\bcustoms fees?\b|"
                      r"\bzollgebühr\w*|\bfrais de douane\b|\bdazi doganali\b|\btax refunds?\b|\bsteuerrückerstattung\w*|"
                      r"\bremboursements? d'impôts?\b|\brimborso fiscale\b|\ba nome della polizia\b|\bim namen der polizei\b",
    "tech_support": r"\btech(?:nical)? support\b|\bremote access\b|\bfernwartung\w*|\bfernzugriff\w*|\banydesk\b|"
                    r"\bteamviewer\b|\bsupport technique\b|\bassistenza tecnica\b",
    "family_emergency": r"\bnew number\b|\bneue (?:handy)?nummer\b|\bnouveau numéro\b|\bnuovo numero\b|\benkeltrick\w*|"
                        r"\bgrandparents? scams?\b|\bfamily emergency\b|\bschockanruf\w*|\b(?:hallo|hi) (?:mama|papa|mum|mom)\b",
    "job_task": r"\bjob (?:offers?|scams?)\b|\bjobangebot\w*|\bstellenangebot\w*|\boffres? d'emploi\b|\bofferte? di lavoro\b|"
                r"\btask scams?\b|\bmoney mules?\b|\bfinanzagent\w*|\bmules? financières?\b",
    "marketplace": r"\bfake[- ]?shops?\b|\bonline[- ]?shops?\b|\bmarketplace\b|\bkleinanzeige\w*|\btutti\.ch\b|\bricardo\b|"
                   r"\banibis\b|\bvinted\b|\bfaux sites? (?:de vente|marchands?)\b|\bboutiques? en ligne\b|\bnegozi\w* online\b",
    "invoice_ceo": r"\bceo[- ]fraud\b|\bbusiness email compromise\b|\bfake invoices?\b|\bfalsche rechnung\w*|"
                   r"\bfausses? factures?\b|\bfals[ae] fattur[ae]\b|\bpayment diversion\b|\bfraude au président\b",
    "prize_lottery": r"\bprizes?\b|\blotter(?:y|ies)\b|\bgewinnspiel\w*|\bgewonnen\b|\bjeux?[- ]concours\b|\bconcorso\b|"
                     r"\bvincit\w*|\bsurveys?\b|\bumfrage\w*|\bsondages?\b|\bgift cards?\b|\bgutschein\w*",
    "account_phishing": r"\bphishing\b|\bpasswords?\b|\bpasswort\w*|\bmots? de passe\b|\bcredentials?\b|\bzugangsdaten\b|"
                        r"\blogin data\b|\bhameçonnage\b|\bidentifiants?\b|\bcredenziali\b",
    "charity": r"\bcharit(?:y|ies)\b|\bdonations?\b|\bspenden\w*|\bdons?\b|\bbeneficenza\b|\braccolta fondi\b",
    "travel_booking": r"\bholiday rentals?\b|\bbooking\.com\b|\bferienwohnung\w*|\blocations? de vacances\b|\bcasa vacanze\b|"
                      r"\bflight tickets?\b|\bflugtickets?\b|\bbillets? d'avion\b",
    "malware": r"\bmalware\b|\bransomware\b|\btrojan\w*|\bspyware\b|\binfostealer\w*|\bschadsoftware\b|\bverschlüsselungstrojaner\b|"
               r"\blogiciels? malveillants?\b|\brançongiciels?\b|\bbotnets?\b",
    "vulnerability": r"\bvulnerabilit(?:y|ies)\b|\bcve-\d{4}-\d+\b|\bschwachstelle\w*|\bsicherheitslücke\w*|\bvulnérabilités?\b|"
                     r"\bvulnerabilità\b|\bzero-day\b",
    "data_breach": r"\bdata (?:breach|leak)e?s?\b|\bdatenleck\w*|\bdatenleak\w*|\bfuites? de données\b|\bviolazion\w* dei dati\b",
}

CHANNELS = {
    "sms": r"\bsms\b|\btext messages?\b|\bsmishing\b",
    "email": r"\be-?mails?\b|\bcourriels?\b|\bposta elettronica\b|\bpec\b",
    "phone_call": r"\bphone calls?\b|\banruf\w*|\btelefonanruf\w*|\bappels? (?:téléphoniques?)?\b|\bchiamat[ae]\b|\btelefonat[ae]\b|\bvishing\b",
    "messenger": r"\bwhatsapp\b|\btelegram\b|\bmessenger\b|\bimessage\b",
    "social_media": r"\bsocial media\b|\bfacebook\b|\binstagram\b|\btiktok\b|\blinkedin\b|\bsozialen? (?:medien|netzwerke\w*)\b|"
                    r"\bréseaux sociaux\b|\bsocial network\w*",
    "website_ad": r"\badverts?\b|\badvertisements?\b|\bwerbung\b|\bwerbeanzeige\w*|\bpublicités?\b|\bpubblicità\b|\bsponsored\b|"
                  r"\bfake websites?\b|\bgefälschte\w* (?:website|webseite|seite)\w*|\bfaux sites?\b|\bsiti? fals[io]\b",
    "qr_code": r"\bqr[- ]?codes?\b|\bcodes? qr\b|\bcodic[ei] qr\b|\bquishing\b",
    "app": r"\bapps?\b|\bapp store\b|\bgoogle play\b|\bapplications? mobiles?\b",
    "letter": r"\bletters?\b|\bbriefe?\b|\bcourriers?\b|\blettere?\b",
}

TECHNIQUES = {
    "ai_voice_clone": r"\bvoice clon\w*|\bcloned voices?\b|\bai[- ]generated voices?\b|\bstimm(?:en)?klon\w*|\bgeklonte\w* stimme\b|"
                      r"\bclonage de (?:la )?voix\b|\bclonazione (?:della )?voce\b",
    "deepfake": r"\bdeep ?fakes?\b|\bdeepfake\w*",
    "ai_generated": r"\bartificial intelligence\b|\bkünstliche\w* intelligenz\b|\bintelligence artificielle\b|"
                    r"\bintelligenza artificiale\b|\bgenerative ai\b|\bai-(?:generated|powered|based)\b|\bki-(?:generiert\w*|gestützt\w*)|"
                    r"\bchatgpt\b|\bllms?\b",
    "qr_phishing": r"\bquishing\b|\bqr[- ]?codes?\b|\bcodes? qr\b|\bcodic[ei] qr\b",
    "caller_id_spoofing": r"\bspoof\w*|\bcaller id\b|\bgefälschte\w* (?:telefon|ruf)?nummer\w*|\bnuméros? usurpés?\b|"
                          r"\busurpation de numéro\b|\bnumer[oi] falsificat\w*",
    "otp_theft": r"\bone[- ]time (?:codes?|passwords?)\b|\botp\b|\b2fa\b|\bmfa\b|\btwo-factor\b|\bzwei-?faktor\w*|"
                 r"\bdouble authentification\b|\bverification codes?\b|\bbestätigungscode\w*|\bcodes? de vérification\b|"
                 r"\bcodic[ei] di verifica\b",
    "sim_swap": r"\bsim[- ]?swap\w*|\bsim-?karten\w*|\bcartes? sim\b",
    "remote_access_tool": r"\banydesk\b|\bteamviewer\b|\bremote (?:access|desktop|control)\b|\bfernzugriff\w*|\bfernwartung\w*|"
                          r"\bprise de (?:contrôle|main) à distance\b|\baccesso remoto\b",
    "fake_app": r"\bfake apps?\b|\bmalicious apps?\b|\bgefälschte\w* apps?\b|\bfausses? applications?\b|\bapp fals[ae]\b",
    "lookalike_domain": r"\blookalike domains?\b|\btyposquat\w*|\bfake domains?\b|\bgefälschte\w* domains?\b|\bfaux domaines?\b",
    "malvertising": r"\bmalvertising\b|\bsponsored (?:ads?|results?|links?)\b|\bsearch (?:engine )?ads?\b|\bgoogle ads\b",
    "impersonation": r"\bimpersonat\w*|\bposing as\b|\bpose as\b|\bin the name of\b|\bim namen (?:der|des|von)\b|"
                     r"\bgeben sich als\b|\bse faisant passer\b|\busurp\w*|\bspacciandosi\b|\bfingendosi\b|\ba nome d[ie]\w*\b",
    "account_hijack": r"\baccount takeovers?\b|\bhijack\w* accounts?\b|\bkonto-?übernahme\w*|\bpiratage de comptes?\b|"
                      r"\bfurto (?:di )?account\b",
    "payment_app": r"\btwint\b|\bpaypal\b|\bapple pay\b|\bgoogle pay\b|\binstant payments?\b",
}

TARGETS = {
    "older_people": r"\bseniors?\b|\belderly\b|\bolder (?:people|adults)\b|\bältere\w* (?:menschen|personen)\b|\brentner\w*|"
                    r"\bpersonnes âgées\b|\banzian[io]\b",
    "young_people": r"\bteen(?:ager)?s?\b|\byoung people\b|\bstudents?\b|\bjugendlich\w*|\bschüler\w*|\bjeunes\b|\bgiovani\b|\bstudent[ie]\b",
    "businesses": r"\bbusinesses\b|\bcompanies\b|\bsmes?\b|\bunternehmen\b|\bfirmen\b|\bentreprises?\b|\bimprese\b|\baziende\b|"
                  r"\bcritical infrastructure\b|\borgani[sz]ations\b|\bcollectivités\b",
    "job_seekers": r"\bjob ?seekers?\b|\bstellensuchend\w*|\bdemandeurs? d'emploi\b|\bin cerca di lavoro\b",
    "online_shoppers": r"\bonline shopp\w*|\bshoppers?\b|\bblack friday\b|\bcyber monday\b|\bonline-?einkauf\w*|\bachats? en ligne\b|"
                       r"\bacquisti online\b",
    "travellers": r"\btravel\w*|\breisende\w*|\bvoyageurs?\b|\bviaggiator[ei]\b|\bholidays?\b|\bferien\b|\bvacances\b|\bvacanz[ae]\b",
    "investors": r"\binvestors?\b|\banleger\w*|\binvestisseurs?\b|\binvestitori\b",
}

COUNTRY_WORDS = {
    "CH": r"\bswitzerland\b|\bswiss\b|\bschweiz\w*|\bsuisse\b|\bsvizzer\w*|\bkantonspolizei\b",
    "DE": r"\bgermany\b|\bgerman\b|\bdeutschland\b|\ballemagne\b|\bgermania\b",
    "AT": r"\baustria\w*|\bösterreich\w*|\bautriche\b",
    "FR": r"\bfrance\b|\bfrench\b|\bfrankreich\b|\bfrancia\b",
    "IT": r"\bitaly\b|\bitalian\b|\bitalien\b|\bitalie\b|\bitalia\b",
    "LI": r"\bliechtenstein\b",
    "GB": r"\bunited kingdom\b|\bbritain\b|\bbritish\b|\bgrossbritannien\b|\broyaume-uni\b|\bregno unito\b",
    "US": r"\bunited states\b|\bu\.s\.|\busa\b|\bamerican\b",
    "NL": r"\bnetherlands\b|\bdutch\b|\bniederlande\b|\bpays-bas\b|\bpaesi bassi\b",
    "ES": r"\bspain\b|\bspanien\b|\bespagne\b|\bspagna\b",
    "BE": r"\bbelgium\b|\bbelgien\b|\bbelgique\b|\bbelgio\b",
}
COUNTRIES = sorted(COUNTRY_WORDS) + ["EU", "INT"]
NEIGHBOURS = {"DE", "AT", "FR", "IT", "LI"}

OUTLOOK = (r"\boutlook\b|\bforecasts?\b|\bpredictions?\b|\bthreat landscape\b|\b(?:coming|next) (?:months|years)\b|"
           r"\byear ahead\b|\bausblick\b|\bprognose\w*|\blagebericht\w*|\bperspectives?\b|\bprévisions?\b|"
           r"\bprevision[ei]\b|\bscenari\b|\bexpected to (?:rise|grow|increase)\b|\b20(?:27|28)\b")
LONG_RANGE = r"\bnext (?:two|2|few) years\b|\b2028\b|\blong[- ]term\b|\blangfristig\w*|\bà long terme\b|\ba lungo termine\b"

STAGES = ("now", "outlook")
WINDOWS = ("0-3", "3-12", "12-24")
# Scam types a member can meet. Malware, vulnerabilities and data leaks matter to members only indirectly.
CONSUMER_SCHEMES = set(SCHEMES) - {"malware", "vulnerability", "data_breach", "invoice_ceo"}

# Starting words for a prepared warning: a member's message is matched when two of them appear.
# Single words only, lower case, in the four languages members write in. The analyst edits them.
WATCH_WORDS = {
    "parcel_delivery": "parcel package delivery redelivery fee paket sendung zustellung gebühr colis livraison frais pacco consegna spedizione",
    "bank_account": "bank account blocked card verify konto gesperrt karte bestätigen compte bloqué carte banque conto bloccato carta banca",
    "investment_crypto": "investment crypto bitcoin profit trading returns investition krypto rendite gewinn investissement crypto rendement investimento cripto guadagno",
    "romance": "love dating relationship money help liebe beziehung geld hilfe amour relation argent aide amore relazione soldi aiuto",
    "sextortion": "video webcam pictures bitcoin pay publish fotos bezahlen veröffentlichen vidéo payer publier foto pagare pubblicare",
    "fake_authority": "police customs tax refund fine polizei zoll steuer busse rückerstattung police douane impôts amende polizia dogana tasse multa",
    "tech_support": "microsoft support virus computer anydesk teamviewer remote fernzugriff ordinateur assistenza computer",
    "family_emergency": "mum dad new number urgent money mama papa neue nummer dringend geld maman papa nouveau numéro mamma papà nuovo numero",
    "job_task": "job salary tasks commission earn home stelle lohn aufgaben verdienen emploi salaire tâches lavoro stipendio compiti",
    "marketplace": "order shop payment advance seller buyer bestellung shop vorkasse verkäufer commande boutique vendeur ordine negozio venditore",
    "invoice_ceo": "invoice iban change urgent transfer rechnung überweisung dringend facture virement urgent fattura bonifico urgente",
    "prize_lottery": "won prize winner survey gift gewonnen preis gewinner umfrage geschenk gagné prix gagnant cadeau vinto premio vincitore regalo",
    "account_phishing": "password login account verify suspended passwort anmelden konto bestätigen mot passe compte connexion password accesso account",
    "charity": "donation donate help victims spende spenden opfer don dons victimes donazione donare vittime",
    "travel_booking": "booking holiday apartment deposit rental buchung ferienwohnung anzahlung réservation location acompte prenotazione vacanza caparra",
    "malware": "download install attachment update virus herunterladen installieren anhang télécharger installer pièce scaricare installare allegato",
    "vulnerability": "update patch security vulnerability aktualisieren sicherheitslücke mise jour aggiornamento",
    "data_breach": "breach leak data stolen datenleck daten gestohlen fuite données violazione dati rubati",
}
TECHNIQUE_WORDS = {
    "ai_voice_clone": "voice call recording urgent stimme anruf voix appel voce chiamata",
    "deepfake": "video celebrity investment promi berühmt célébrité vidéo celebrità",
    "qr_phishing": "qr code scan scannen scanner scansiona",
    "otp_theft": "code sms verification confirm bestätigungscode code vérification codice verifica",
    "remote_access_tool": "anydesk teamviewer remote fernzugriff distance remoto",
    "payment_app": "twint paypal payment zahlung paiement pagamento",
}


def _compile(table: dict[str, str]) -> dict[str, re.Pattern]:
    return {code: re.compile(pattern, re.I) for code, pattern in table.items()}


_SCHEMES, _CHANNELS, _TECHNIQUES, _TARGETS = map(_compile, (SCHEMES, CHANNELS, TECHNIQUES, TARGETS))
_COUNTRIES = _compile(COUNTRY_WORDS)
_OUTLOOK, _LONG = re.compile(OUTLOOK, re.I), re.compile(LONG_RANGE, re.I)
ALLOWED = {"schemes": sorted(SCHEMES), "channels": sorted(CHANNELS), "techniques": sorted(TECHNIQUES),
           "targets": sorted(TARGETS) + ["general_public"], "countries": COUNTRIES}


def rule_tags(text: str, source_country: str, kind: str) -> dict:
    """Tags from keyword rules. The source's own country is always included."""
    found = lambda table: sorted(code for code, pattern in table.items() if pattern.search(text))  # noqa: E731
    schemes = found(_SCHEMES)
    countries = sorted(set(found(_COUNTRIES)) | {source_country})
    consumer = kind == "consumer" or (kind == "mixed" and bool(set(schemes) & CONSUMER_SCHEMES))
    targets = found(_TARGETS) or (["general_public"] if consumer else [])
    outlook = bool(_OUTLOOK.search(text))
    return {"schemes": schemes, "channels": found(_CHANNELS), "techniques": found(_TECHNIQUES), "targets": targets,
            "countries": countries, "stage": "outlook" if outlook else "now",
            "window": ("12-24" if _LONG.search(text) else "3-12") if outlook else None, "consumer": consumer}


def clean_tags(raw: object, source_country: str) -> dict | None:
    """Model output reduced to allowed values. Returns None when the shape is wrong."""
    if not isinstance(raw, dict):
        return None
    tags = {}
    for key, allowed in ALLOWED.items():
        values = raw.get(key, [])
        if not isinstance(values, list):
            return None
        tags[key] = sorted({v for v in values if isinstance(v, str) and v in allowed})
    tags["countries"] = sorted(set(tags["countries"]) | {source_country})
    stage = raw.get("stage", "now")
    window = raw.get("window")
    consumer = raw.get("consumer")
    if stage not in STAGES or not isinstance(consumer, bool):
        return None
    tags["stage"] = stage
    tags["window"] = window if stage == "outlook" and window in WINDOWS else ("3-12" if stage == "outlook" else None)
    tags["consumer"] = consumer
    return tags


def topics(tags: dict) -> list[str]:
    """The trend keys an item counts towards: its scam types and techniques."""
    return [f"scheme:{s}" for s in tags.get("schemes", [])] + [f"technique:{t}" for t in tags.get("techniques", [])]


def watch_words(topic: str) -> list[str]:
    kind, code = topic.split(":", 1)
    words = (WATCH_WORDS if kind == "scheme" else TECHNIQUE_WORDS).get(code, "")
    return list(dict.fromkeys(words.split()))
