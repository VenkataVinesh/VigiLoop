"""Fixed member-facing sentences. DE/FR/IT are drafts or machine translations and need native-speaker review."""
import json
from pathlib import Path

TEXT = {
    "en": {
        "suspicious": "This message shows warning signs. This is not proof of fraud.",
        "uncertain": "We cannot tell from the checks performed. Treat it with care.",
        "no_indicators_detected": "No suspicious indicators were detected in the checks performed. "
                                  "This does not verify the sender or guarantee the message is safe.",
        "act_remote": "End the contact and do not give anyone access to your device. "
                      "If you already did, disconnect it and call your bank.",
        "act_suspicious": "Do not click links, pay or share codes. Contact the organisation using a number or "
                          "website you look up yourself.",
        "act_uncertain": "Before acting, confirm with the organisation through a channel you look up yourself.",
        "act_none": "If anything is unexpected, still confirm with the sender through a channel you already trust.",
    },
    "de": {
        "suspicious": "Diese Nachricht zeigt Warnzeichen. Das ist kein Beweis für Betrug.",
        "uncertain": "Mit den durchgeführten Prüfungen lässt sich das nicht beurteilen. Seien Sie vorsichtig.",
        "no_indicators_detected": "Bei den durchgeführten Prüfungen wurden keine verdächtigen Merkmale gefunden. "
                                  "Das bestätigt weder den Absender noch, dass die Nachricht sicher ist.",
        "act_remote": "Beenden Sie den Kontakt und gewähren Sie niemandem Zugriff auf Ihr Gerät. "
                      "Falls schon geschehen: Gerät vom Netz trennen und Ihre Bank anrufen.",
        "act_suspicious": "Keine Links anklicken, nichts bezahlen, keine Codes weitergeben. Kontaktieren Sie die "
                          "Organisation über eine Nummer oder Website, die Sie selbst heraussuchen.",
        "act_uncertain": "Fragen Sie vor dem Handeln bei der Organisation über einen selbst gesuchten Weg nach.",
        "act_none": "Wenn etwas unerwartet ist, fragen Sie dennoch über einen vertrauten Weg beim Absender nach.",
    },
    "fr": {
        "suspicious": "Ce message présente des signes d'alerte. Cela ne prouve pas une fraude.",
        "uncertain": "Les vérifications effectuées ne permettent pas de conclure. Restez prudent.",
        "no_indicators_detected": "Aucun indice suspect n'a été détecté par les vérifications effectuées. "
                                  "Cela ne confirme ni l'expéditeur ni que le message est sans risque.",
        "act_remote": "Mettez fin au contact et ne donnez à personne l'accès à votre appareil. "
                      "Si c'est déjà fait, déconnectez-le et appelez votre banque.",
        "act_suspicious": "Ne cliquez sur aucun lien, ne payez rien et ne partagez aucun code. Contactez "
                          "l'organisation via un numéro ou un site que vous cherchez vous-même.",
        "act_uncertain": "Avant d'agir, vérifiez auprès de l'organisation par un moyen que vous cherchez vous-même.",
        "act_none": "Si quelque chose vous surprend, confirmez tout de même auprès de l'expéditeur par un canal connu.",
    },
    "it": {
        "suspicious": "Questo messaggio presenta segnali di allarme. Non è una prova di frode.",
        "uncertain": "Dai controlli eseguiti non è possibile stabilirlo. Faccia attenzione.",
        "no_indicators_detected": "I controlli eseguiti non hanno rilevato elementi sospetti. "
                                  "Questo non verifica il mittente né garantisce che il messaggio sia sicuro.",
        "act_remote": "Interrompa il contatto e non dia a nessuno accesso al suo dispositivo. "
                      "Se l'ha già fatto, lo scolleghi e chiami la sua banca.",
        "act_suspicious": "Non clicchi sui link, non paghi e non condivida codici. Contatti l'organizzazione "
                          "con un numero o un sito che cerca lei stesso.",
        "act_uncertain": "Prima di agire, verifichi con l'organizzazione tramite un canale che cerca lei stesso.",
        "act_none": "Se qualcosa è inatteso, confermi comunque con il mittente tramite un canale di fiducia.",
    },
}

LOCALES = Path(__file__).resolve().parent / "locales"
EN: dict[str, str] = json.loads((LOCALES.parent / "strings_en.json").read_text(encoding="utf-8"))
_STRINGS = {code: json.loads(path.read_text(encoding="utf-8")) if (path := LOCALES / f"{code}.json").exists() else {}
            for code in ("de", "fr", "it")}


def t(language: str, key: str, **values) -> str:
    """The sentence in `language`, or English where no translation exists."""
    return _STRINGS.get(language, {}).get(key, EN[key]).format(**values)


def translated(language: str) -> bool:
    return language == "en" or bool(_STRINGS.get(language))
