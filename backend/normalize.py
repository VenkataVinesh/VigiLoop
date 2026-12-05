"""Turns untrusted submitted text into redacted text, indicators and rule signals.

Parsing only: nothing here opens a URL, resolves DNS or executes content.
"""
import hashlib
import html
import ipaddress
import re
import unicodedata
from dataclasses import dataclass, field
from email import policy
from email.parser import Parser
from urllib.parse import urlsplit

from . import club

OFFICIAL_DOMAINS = {
    "post": {"post.ch"}, "tcs": {"tcs.ch"}, "ubs": {"ubs.com"}, "postfinance": {"postfinance.ch"},
    "dhl": {"dhl.com", "dhl.ch"}, "swisscom": {"swisscom.ch"}, "sbb": {"sbb.ch"}, "twint": {"twint.ch"},
}
BRAND_PATTERNS = {
    "post": r"swiss ?post|die post|la poste|la posta", "tcs": r"\btcs\b|touring club",
    "ubs": r"\bubs\b", "postfinance": r"postfinance", "dhl": r"\bdhl\b",
    "swisscom": r"swisscom", "sbb": r"\bsbb\b", "twint": r"\btwint\b",
}
# Another club adds its own official domains and brand wording through its profile.
for _brand, _domains in club.profile().get("official_domains", {}).items():
    OFFICIAL_DOMAINS[_brand] = OFFICIAL_DOMAINS.get(_brand, set()) | set(_domains)
BRAND_PATTERNS.update(club.profile().get("brand_patterns", {}))
# Names that scammers imitate. Short names are left to the exact-label check to avoid false alarms.
LOOKALIKE_BRANDS = ("postfinance", "swisscom", "swisspost", "raiffeisen", "touringclub")
DIGIT_LOOKALIKES = str.maketrans("0135", "oles")

SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "cutt.ly", "rb.gy", "aka.ms", "share.google"}
SHARED_HOSTS = {"google.com", "sites.google.com", "docs.google.com", "forms.gle", "github.io",
                "wa.me", "youtube.com", "facebook.com", "linkedin.com",
                # Large providers and file hosts: sharing one of these does not connect two reports.
                "googleapis.com", "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "microsoft.com",
                "office365.com", "amazonaws.com", "w3.org"}

REQUEST_SIGNALS = {
    "payment_request": r"\bpay(?:ing|ment)?\b|\bfee\b|\btransfer\b|\bgift ?cards?\b|\bbitcoin\b|"
                       r"\bbezahlen\b|\bzahlen\b|\bzahlung\b|\bgebühr\b|\büberweis|\bpayer\b|\bpaiement\b|\bfrais\b|"
                       r"\bpagare\b|\bpagamento\b|\bsend (?:me )?(?:some )?money\b|\bgeld (?:schicken|senden|überweisen)\b|"
                       r"\bschick(?:st)? (?:du )?mir (?:bitte )?(?:etwas )?geld\b|\benvo\w+(?:-moi| moi)? de l'argent\b|"
                       r"\b(?:manda|invia)(?:r?mi|re)? (?:dei |i )?soldi\b|"
                       r"\bupfront (?:deposit|fee|payment)\b|\b(?:erste einzahlung|zusatzüberweisung|vorauszahlung)\b|"
                       r"\b(?:avance|acompte) (?:est )?(?:demand[ée]|exig[ée])\w*\b|"
                       r"\b(?:chiede|richiede|pretende)\b[^.!?;\n]{0,35}\b(?:cauzione|anticipo|denaro)\b",
    "credential_request": r"\bpassword\b|\blog ?in\b|\bsign in\b|\b(?:verify|confirm|update|validate) your\b|"
                          r"\bcard (?:details|number)\b|\b(?:send|share|give|enter|tell)\b[^.!?]{0,30}\b(?:code|otp|pin)\b|"
                          r"\bpasswort\b|\bbestätigen sie\b|\bmot de passe\b|\b(?:vérifiez|confirmez) votre\b|"
                          r"\bverifica(?:re)? (?:il|la)\b|"
                          r"\b(?:asks? for|asked for|requests?|requested)\b[^.!?;\n]{0,35}\b(?:one[- ]time|verification) code\b|"
                          r"\b(?:zugangsnummer|bestätigungscode|einmalcode)\b[^.!?;\n]{0,55}"
                          r"\b(?:zurückmeld\w*|weitergeb\w*|durchgeb\w*|witergib\w*|mitteil\w*)\b|"
                          r"\b(?:communiquer|transmettre|renvoyer)\b[^.!?;\n]{0,30}\b(?:code|mot de passe)\b|"
                          r"\b(?:comunicare|inoltrare|inviare)\b[^.!?;\n]{0,30}\b(?:il codice|l['’]otp)\b",
    "remote_access_request": r"\bany ?desk\b|\bteam ?viewer\b|\bremote access\b|\bfernzugriff\b|"
                             r"\b(?:access(?: to)?|control) (?:my|your) (?:computer|screen|device)\b|"
                             r"\bzugriff auf (?:meinen?|ihren?) (?:computer|rechner|bildschirm)\b|"
                             r"\b(?:contrôler|prendre le contrôle de) (?:mon|votre) (?:ordinateur|écran) à distance\b|"
                             r"\b(?:accedere|entrare) (?:al|nel) (?:mio|tuo|suo) (?:computer|schermo|dispositivo)\b",
    # Only counted together with a prize or gift offer (see normalize): "click here" alone is everywhere.
    "claim_request": r"\bclaim\b|\bclick (?:here|now|below)\b|\bchoose your\b|\bjetzt klicken\b|\bhier klicken\b|"
                     r"\banfordern\b|\bwählen sie\b|\bcliquez\b|\bréclamez\b|\bchoisissez\b|\bclicca\b|\bscegli\b|"
                     r"\brichiedi\b",
}
CONTEXT_SIGNALS = {
    "urgency_or_threat": r"\burgent(?:ly)?\b|\bimmediately\b|\bwithin \d+ ?(?:hours?|h|minutes?|days?)\b|"
                         r"\bsuspended\b|\bblocked\b|\bfinal (?:notice|warning)\b|\bexpires?\b|\bact now\b|"
                         r"\blegal action\b|\bsofort\b|\bdringend\b|\bgesperrt\b|\bimmédiatement\b|\bbloqué\b|"
                         r"\bsubito\b|\bbloccato\b|\b(?:innert|innerhalb(?: von)?) \d+ ?(?:stunden|tagen?)\b",
    "reward_lure": r"\byou(?:'ve| have)? won\b|\bprize\b|\brefund\b(?! polic)|\breward\b|\bgewonnen\b|"
                   r"\bremboursement\b|\brimborso\b|\bfree gift\b|\bgratis-?geschenk\b|\bvöllig kostenlos\b|"
                   r"\bkostenloses? (?:set|geschenk)\b|\bcadeau (?:gratuit|offert)\b|\bregalo gratuito\b|\bin omaggio\b",
    "new_number_claim": r"\b(?:this is |here's )?my new (?:phone )?number\b|\bmeine neue (?:handy)?nummer\b|"
                        r"\bmon nouveau num[ée]ro\b|\b(?:il )?mio nuovo numero\b",
    "secrecy_request": r"\b(?:do not|don't) tell\b|\bkeep (?:this )?(?:secret|confidential)\b|"
                       r"\bstay on the (?:line|phone)\b",
}
# Sentences that warn against sharing secrets must not count as a request for them.
PROTECTIVE = re.compile(
    r"\b(?:never|will not|won't|do not|don't)\b[^.!?;\n]{0,20}\b(?:ask|share|send|give|disclose)\b|"
    r"\b(?:niemals|nie|nicht)\b[^.!?;\n]{0,20}\b(?:weitergeben|durchgeben|mitteilen)\b|"
    r"\b(?:ne\s+)?jamais (?:communiquer|transmettre|renvoyer)\b|"
    r"\bne (?:communiquez|transmettez|renvoyez) jamais\b|"
    r"\bnon (?:comunicare|inoltrare|inviare)\b"
)

# A fee to release a delivery, paid through a link that is not an official address.
PARCEL_WORDS = re.compile(r"\bparcel\b|\bpackage\b|\bshipment\b|\bredelivery\b|\bdelivery\b|\bcustoms\b|"
                          r"\bpaket\w*|\bsendung\b|\bzustell\w*|\bzoll\w*|\bcolis\b|\blivraison\b|\bdouane\b|"
                          r"\bdédouanement\b|\bpacco\b|\bconsegna\b|\bspedizione\b|\bdogana\b")

# A shop confirming that a fee has been settled asks for nothing.
SETTLED_PAYMENT = re.compile(
    r"\b(?<!not )already (?:been )?(?:paid|charged)\b|"
    r"\bbereits (?:bezahlt|belastet|verrechnet|abgebucht)\b|"
    r"\bdéjà (?:été )?(?:payé|débité|réglé|prélevé)e?s?\b|"
    r"\bgià (?:stat[oa] )?(?:pagat|addebitat)[oaie]\b"
)
NO_PAYMENT_DUE = re.compile(
    r"\b(?:no (?:further )?payment (?:is )?(?:due|required)|no (?:extra |additional )?fee (?:is )?due)\b|"
    r"\bkeine (?:weitere )?(?:überweisung|zahlung) (?:nötig|erforderlich)\b|"
    r"\baucune donnée de paiement n['’]est demandée\b|"
    r"\bnessun(?: altro)? pagamento (?:è )?(?:richiesto|dovuto)\b"
)
PAYMENT_ACTION = re.compile(
    r"\b(?:pay|send (?:me )?money|(?:please |must )?transfer funds|(?:please|must) transfer|"
    r"bezahlen|zahlen|überweisen|payer|payez|"
    r"régler|réglez|verser|pagare|paga|versare)\b"
)
SEPARATE_PAYMENT_DUE = re.compile(
    r"\b(?:another|separate|additional|remaining|upfront)\b[^.!?;\n]{0,25}"
    r"\b(?:fee|deposit|payment|charge|transfer)\b[^.!?;\n]{0,20}\b(?:due|required|pending|owed)\b|"
    r"\b(?:weitere|neue|zusätzliche)\b[^.!?;\n]{0,15}\b(?:gebühr|zahlung|überweisung)\b"
    r"[^.!?;\n]{0,20}\b(?:fällig|erforderlich|offen)\b|"
    r"\b(?:frais|versement|paiement)\s+(?:supplémentaires?|additionnels?)\b"
    r"[^.!?;\n]{0,20}\b(?:dus?|dû|nécessaires?|requis)\b|"
    r"\b(?:contributo|pagamento|deposito)\s+(?:separato|aggiuntivo)\b"
    r"[^.!?;\n]{0,20}\b(?:dovuto|richiesto)\b"
)
SENTENCE_END = re.compile(r"(?<=[.!?])\s+|\n")
PAYMENT_CLAUSES = re.compile(r"[;,]|\b(?:but|however|aber|jedoch|mais|pourtant|però|tuttavia)\b")


def payment_requested(clauses: list[str]) -> bool:
    for clause in clauses:
        if not re.search(REQUEST_SIGNALS["payment_request"], clause):
            continue
        # A receipt can mention a fee without asking for one. Separate actions still count.
        settled = (SETTLED_PAYMENT.search(clause) or NO_PAYMENT_DUE.search(clause)) and "?" not in clause
        positive_text = NO_PAYMENT_DUE.sub("", clause)
        if not settled or PAYMENT_ACTION.search(positive_text) or SEPARATE_PAYMENT_DUE.search(positive_text):
            return True
    return False

STOPWORDS = set("a an and are as at be by for from has have in is it of on or our please that the this to "
                "was we will with you your der die das und ist sie ihr ein eine zu mit le la les et est vous votre "
                "un une de des il lo e per con dear hello hi link name phone email".split())
LANGUAGE_HINTS = set("the you your is to and please are we at on der die das und sie ihr ist le la les vous votre "
                     "est il per con una pay call bank".split())

TLDS = ("com|net|org|ch|de|fr|it|io|info|xyz|top|click|online|site|shop|live|ru|cn|co|me|app|link|"
        "support|help|biz|pw|cc|ly|gl|gle|example|test|invalid")
SCHEME_URL = r"https?://[^\s<>\"']+"
# Text recognition in screenshots misreads the scheme ("hups://", "https : //"); the link must not vanish.
MISREAD_SCHEME = re.compile(r"(?i)\b(h[a-z]{2,5}|ttps?|nttps?)\s?[:;]\s?/\s?/[ \t]?")
# A long link wrapped onto the next line right after "//" or a hyphen.
WRAPPED_URL = re.compile(r"(?i)(https?://(?:[^\s<>\"']{0,300}-)?)\n(?=\w)")
BARE_URL = rf"(?<![\w./-])(?:[\w-]+\.)+(?:{TLDS})\b(?:/[^\s<>\"'\]]*)?"
# The lookbehind lets a match start only at the beginning of a run, which keeps long runs linear.
EMAIL_RE = re.compile(r"(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b")
CARD_RE = re.compile(r"\b(?:\d[ -]?){13,19}\b")
PHONE_RE = re.compile(r"(?<![\w.])\+?\(?\d(?:[\d ()/.-]{6,}\d)")
DATE_RE = re.compile(r"\(?(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})(?!\d)")
CODE_RE = re.compile(r"\b((?:code|otp|pin|passcode|password)\b\W{0,3}(?:is\W{0,3})?)([A-Za-z]*\d[\w!@#$%]{2,})", re.I)
LONG_NUMBER_RE = re.compile(r"(\[link: [^\]]*\])|\d{7,}")
NAME_RE = re.compile(r"\b((?i:dear|hello|hi|bonjour|hallo|ciao)\s+(?:(?i:mr|mrs|ms|herr|frau)\.?\s+)?)"
                     r"(?!Customer|Member|Sir|Madam)([A-ZÀ-Ü][\w'-]+(?:[ \t]+[A-ZÀ-Ü][\w'-]+)?)")


@dataclass
class Url:
    host: str
    domain: str
    flags: list[str] = field(default_factory=list)


@dataclass
class Normalized:
    redacted: str
    urls: list[Url]
    signals: list[str]
    indicators: list[str]
    tokens: list[str]
    redactions: list[str]
    warnings: list[str]
    language_supported: bool


def registrable(host: str) -> str:
    # Last-two-labels approximation; there is no public suffix list.
    parts = host.split(".")
    if len(parts) > 2 and parts[-2] in {"co", "com", "org", "gov"} and len(parts[-1]) == 2:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def is_official(domain: str) -> bool:
    return any(domain in domains for domains in OFFICIAL_DOMAINS.values())


def _one_edit_apart(a: str, b: str) -> bool:
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    start = 0
    while start < min(len(a), len(b)) and a[start] == b[start]:
        start += 1
    return a[start + (len(a) >= len(b)):] == b[start + (len(b) >= len(a)):]


def imitates_brand(host: str) -> bool:
    """A name written with swapped characters, one typo, or glued to other words in an unofficial domain."""
    for label in re.split(r"[.-]", host.lower()):
        folded = label.translate(DIGIT_LOOKALIKES).replace("rn", "m").replace("vv", "w")
        if folded != label and folded in set(OFFICIAL_DOMAINS) | set(LOOKALIKE_BRANDS):
            return True
        if any(brand in folded or _one_edit_apart(folded, brand) for brand in LOOKALIKE_BRANDS):
            return True
    return False


def valid_iban(compact: str) -> bool:
    digits = "".join(str(int(c, 36)) for c in compact[4:] + compact[:4])
    return 15 <= len(compact) <= 34 and int(digits) % 97 == 1


def fingerprint(value: str) -> str:
    """Lets values be compared without storing them in readable form. It is not anonymisation."""
    return hashlib.sha256(value.encode()).hexdigest()[:16]


def parse_url(raw: str) -> Url | None:
    candidate = raw.rstrip(".,;:!?)]}")
    try:
        parts = urlsplit(candidate if "://" in candidate else "//" + candidate)
        host = (parts.hostname or "").rstrip(".")
        port = parts.port
    except ValueError:
        return None
    if not host:
        return None
    flags = []
    if not host.isascii():
        flags.append("non_ascii_host")
        try:
            host = host.encode("idna").decode()
        except UnicodeError:
            pass
    if host.startswith("xn--") or ".xn--" in host:
        flags.append("punycode_host")
    try:
        ipaddress.ip_address(host)
        domain = host
        flags.append("ip_address_link")
    except ValueError:
        domain = registrable(host)
    if parts.username:
        flags.append("userinfo_in_link")
    if port not in (None, 80, 443):
        flags.append("unusual_port")
    if domain in SHORTENERS:
        flags.append("shortened_link")
    if not is_official(domain) and set(re.split(r"[.-]", host)) & set(OFFICIAL_DOMAINS):
        flags.append("brand_name_in_unofficial_domain")
    elif not is_official(domain) and imitates_brand(host):
        flags.append("lookalike_domain")
    return Url(host, domain, flags)


def brand_sender_mismatch(text: str) -> bool:
    """"TCS <someone@unrelated.example>": a known name shown in front of an address that is not theirs."""
    for name, address in re.findall(r"([^\n<>]{2,60})<\s*([\w.+-]+@[\w-]+(?:\.[\w-]+)+)\s*>", text):
        domain = registrable(address.split("@")[1].lower())
        if any(re.search(p, name.lower()) and domain not in OFFICIAL_DOMAINS[b] for b, p in BRAND_PATTERNS.items()):
            return True
    return False


def _email_body(text: str, warnings: list[str]) -> tuple[str, list[str]]:
    # Real mail files can start with any header (ARC-Seal, Authentication-Results, X-...), so look at
    # the whole first block rather than the first line.
    text = text.lstrip("\ufeff \t\r\n").replace("\r\n", "\n")
    head = text.split("\n\n", 1)[0]
    if not (re.match(r"[!-9;-~]+:", head) and re.search(r"(?im)^(?:from|subject|received|mime-version):", head)):
        return text, []
    signals: list[str] = []
    try:
        message = Parser(policy=policy.default).parsestr(text)
        sender = EMAIL_RE.search(str(message.get("from", "")))
        reply = EMAIL_RE.search(str(message.get("reply-to", "")))
        if sender and reply:
            if registrable(sender[0].split("@")[1].lower()) != registrable(reply[0].split("@")[1].lower()):
                signals.append("reply_to_mismatch")
        if brand_sender_mismatch(str(message.get("from", ""))):
            signals.append("brand_sender_mismatch")
        bodies, links = [], []
        for count, part in enumerate(message.walk()):
            if count > 30:
                warnings.append("email_parts_truncated")
                break
            if part.is_multipart():
                continue
            if part.get_content_disposition() == "attachment":
                warnings.append("attachment_not_opened")
            elif part.get_content_type() == "text/plain":
                bodies.append(part.get_content())
            elif part.get_content_type() == "text/html":
                markup = part.get_content()
                links += re.findall(r"href\s*=\s*[\"'](https?://[^\"'\s>]+)", markup, re.I)
                visible = re.sub(r"(?is)<(script|style)\b.*?(?:</\1>|\Z)", " ", markup)
                bodies.append(html.unescape(re.sub(r"<[^<>]+>", " ", visible)))
        return "\n".join([str(message.get("subject", ""))] + bodies + links), signals
    except Exception:  # hostile MIME must degrade to plain text, never crash
        warnings.append("email_parse_failed")
        return text, signals


def normalize(channel: str, text: str) -> Normalized:
    warnings: list[str] = []
    signals: list[str] = []
    if channel == "email":
        text, signals = _email_body(text, warnings)
    text = unicodedata.normalize("NFKC", text)
    if any(unicodedata.category(c) == "Cf" for c in text):
        warnings.append("hidden_characters_removed")
    text = "".join(c for c in text if c in "\n\t" or unicodedata.category(c)[0] != "C")
    text = re.sub(r"(?i)\bhxxp", "http", text).replace("[.]", ".").replace("(.)", ".")
    text = MISREAD_SCHEME.sub(lambda m: "http://" if m[1].lower() == "http" else "https://", text)
    text = WRAPPED_URL.sub(r"\1", text)
    if brand_sender_mismatch(text):
        signals.append("brand_sender_mismatch")

    redactions: set[str] = set()
    urls: list[Url] = []
    phones: list[str] = []
    ibans: list[str] = []

    def mask(label):
        def replace(match):
            redactions.add(label)
            return f"[{label}]"
        return replace

    def replace_url(match):
        url = parse_url(match[0])
        if not url:
            return "[link]"
        urls.append(url)
        rest = match[0].split("://")[-1].rstrip(".,;:!?)/")
        if "/" in rest or "@" in rest or "?" in rest:
            redactions.add("link_path_or_query")
        trailing = match[0][len(match[0].rstrip(".,;:!?")):]
        return f"[link: {url.host}]{trailing}"

    def replace_phone(match):
        digits = re.sub(r"\D", "", match[0])
        if len(digits) < 8 or DATE_RE.match(match[0]):
            return match[0]
        redactions.add("phone")
        # Redact any long number, but only fingerprint ones written like a phone number, so that
        # order or amount digits cannot link unrelated reports.
        if match[0].startswith(("+", "0", "(")):
            phones.append(digits[-9:])
        return "[phone]"

    def replace_bare(match):
        # Skip hosts already written out as "[link: host]".
        if match.string[:match.start()].endswith("[link: "):
            return match[0]
        return replace_url(match)

    def replace_iban(match):
        compact = match[0].replace(" ", "")
        if valid_iban(compact):
            ibans.append(compact)
        redactions.add("iban")
        return "[iban]"

    # Scheme links go first so that user:password@host is parsed as a link, not an email address.
    redacted = re.sub(SCHEME_URL, replace_url, text, flags=re.I)
    redacted = EMAIL_RE.sub(mask("email"), redacted)
    redacted = re.sub(BARE_URL, replace_bare, redacted, flags=re.I)
    redacted = IBAN_RE.sub(replace_iban, redacted)
    redacted = CARD_RE.sub(mask("card_number"), redacted)
    redacted = PHONE_RE.sub(replace_phone, redacted)
    redacted = CODE_RE.sub(lambda m: (redactions.add("code"), m[1] + "[code]")[1], redacted)
    redacted = NAME_RE.sub(lambda m: (redactions.add("name"), m[1] + "[name]")[1], redacted)
    # Reference, customer or account numbers glued to letters ("AB123456789") are not phone-shaped.
    redacted = LONG_NUMBER_RE.sub(lambda m: m[1] or mask("phone")(m), redacted)
    redacted = re.sub(r"[ \t]+", " ", redacted).strip()

    prose = re.sub(r"\[[^\[\]]*\]", " ", redacted).lower()
    sentences = SENTENCE_END.split(prose)
    if payment_requested([clause for sentence in sentences for clause in PAYMENT_CLAUSES.split(sentence)
                          if not PROTECTIVE.search(clause)]):
        signals.append("payment_request")
    asking = [sentence for sentence in sentences if not PROTECTIVE.search(sentence)]
    signals += [name for name, pattern in REQUEST_SIGNALS.items()
                if name != "payment_request" and any(re.search(pattern, sentence) for sentence in asking)]
    signals += [name for name, pattern in CONTEXT_SIGNALS.items() if re.search(pattern, prose)]
    if "reward_lure" not in signals:
        signals = [s for s in signals if s != "claim_request"]
    brands = [b for b, pattern in BRAND_PATTERNS.items() if re.search(pattern, prose)]
    for url in urls:
        signals += url.flags
        if brands and not any(url.domain in OFFICIAL_DOMAINS[b] for b in brands):
            signals.append("brand_link_mismatch")
    unofficial = any(not is_official(u.domain) and u.host not in SHARED_HOSTS for u in urls)
    if "payment_request" in signals and unofficial and PARCEL_WORDS.search(prose):
        signals.append("delivery_fee_link")
    if any(not iban.startswith(("CH", "LI")) for iban in ibans):
        signals.append("foreign_iban")
    signals = list(dict.fromkeys(signals))

    indicators = [f"domain:{u.domain}" for u in urls
                  if not is_official(u.domain) and u.domain not in SHORTENERS | SHARED_HOSTS
                  and u.host not in SHARED_HOSTS]
    indicators += [f"phone:{fingerprint(p)}" for p in phones]
    indicators += [f"iban:{fingerprint(i)}" for i in ibans]
    words = re.findall(r"[^\W\d_]{2,}", prose)
    # Only fingerprints of words are kept: similarity needs equality, not the words themselves.
    tokens = sorted({fingerprint(w) for w in words if w not in STOPWORDS})
    letters = [c for c in prose if c.isalpha()]
    latin = sum("LATIN" in unicodedata.name(c, "") for c in letters)
    supported = bool(set(words) & LANGUAGE_HINTS) and latin >= 0.8 * len(letters)
    return Normalized(redacted, urls, signals, list(dict.fromkeys(indicators)), tokens,
                      sorted(redactions), warnings, supported)
