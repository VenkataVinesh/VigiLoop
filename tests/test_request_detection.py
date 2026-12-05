import sqlite3

import pytest

from backend import model
from backend.normalize import normalize
from backend.schemas import AnalysisRequest
from backend.store import SCHEMA
from backend.verdict import analyze


@pytest.mark.parametrize("text", [
    "Your delivery fee was already charged and no further payment is due. Receipt at https://shipping-receipt.example/view",
    "Die Paketgebühr wurde bereits abgebucht. Den Beleg finden Sie bei https://lieferbeleg.example/status.",
    "Les frais du colis ont déjà été prélevés. Reçu à https://recu-colis.example/voir.",
    "Il pagamento per la consegna è già stato addebitato. Ricevuta su https://ricevuta.example/leggi.",
])
def test_receipt_does_not_request_payment(text):
    signals = normalize("email", text).signals
    assert "payment_request" not in signals
    assert "delivery_fee_link" not in signals


@pytest.mark.parametrize("text", [
    "The delivery fee was already charged, but pay the separate customs fee at https://customs.example/a",
    "Die Sendung wurde bereits bezahlt. Zahlen Sie die neue Zollgebühr bei https://lieferung.example/.",
    "The parcel fee was already charged and a separate customs fee is due at https://customs.example/view.",
    "Le paiement du colis a déjà été débité et des frais supplémentaires sont dus : https://douane.example/recu.",
])
def test_separate_payment_request_survives_receipt_language(text):
    signals = normalize("email", text).signals
    assert {"payment_request", "delivery_fee_link"} <= set(signals)


def test_settled_receipt_does_not_prompt_a_possible_warning(monkeypatch):
    monkeypatch.setattr(model, "configured", lambda: True)
    monkeypatch.setattr(model, "assess", lambda payload, evidence_ids, language: (
        "success", {"verdict": "suspicious", "ids": list(evidence_ids), "rationale": "Verify independently."}
    ))
    scheme_calls = []
    monkeypatch.setattr(model, "match_scheme", lambda *_: scheme_calls.append(True) or "alert")
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        db.execute(
            "INSERT INTO alerts(id,campaign_id,title,advice,indicators,patterns,approved_at) VALUES (?,?,?,?,?,?,?)",
            ("alert", "campaign", "Delivery warning", "Use the original carrier.", "[]", "[]", "2026-12-05"),
        )
        result, _ = analyze(AnalysisRequest(
            channel="email", text="The delivery fee was already charged. Copy at https://shop.example/receipt",
            allow_external_model=True,
        ), db)
    assert result.verdict == "uncertain"
    assert result.matched_alerts == []
    assert scheme_calls == []


@pytest.mark.parametrize("positive, counter, signal", [
    ("The caller asked for my one-time code.",
     "Your one-time code is ready. Never share it with anyone.", "credential_request"),
    ("Ein Anrufer wollte, dass ich den Bestätigungscode zurückmelde.",
     "Den Bestätigungscode niemals weitergeben.", "credential_request"),
    ("On me demande de transmettre le code de confirmation.",
     "Ne jamais transmettre le code de confirmation.", "credential_request"),
    ("Mi ha chiesto di inviare il codice di accesso.",
     "Non inviare il codice a nessuno.", "credential_request"),
    ("Le support voulait contrôler mon ordinateur à distance.",
     "Mon ordinateur est revenu du magasin après réparation.", "remote_access_request"),
    ("Un addetto vuole accedere al mio schermo.",
     "Lo schermo della sala è disponibile per la presentazione.", "remote_access_request"),
    ("The caller asked for an upfront deposit to start work.",
     "The deposit receipt is available from your rental office.", "payment_request"),
])
def test_action_phrasing_has_a_legitimate_counterexample(positive, counter, signal):
    assert signal in normalize("sms", positive).signals
    assert signal not in normalize("sms", counter).signals
