"""Machine-translates fixed backend sentences that have no translation yet. Only our own strings are sent.

    .venv\\Scripts\\python -X utf8 -m scripts.translate_strings
"""
import json
import re

from backend import model
from backend.i18n import EN, LOCALES

SYSTEM = ("You translate interface sentences of a Swiss anti-scam service from English into {language}. "
          "Address the reader formally. Keep every {{placeholder}}, name and email address exactly as written. "
          "Never claim that anything is safe. Reply with only a JSON object using the same keys.")
LANGUAGES = {"de": "Swiss Standard German (no sharp s)", "fr": "Swiss French", "it": "Swiss Italian"}
BATCH = 20


def placeholders(text: str) -> list[str]:
    return sorted(re.findall(r"\{\w+\}", text))


def main() -> None:
    LOCALES.mkdir(exist_ok=True)
    for code, language in LANGUAGES.items():
        path = LOCALES / f"{code}.json"
        done: dict[str, str] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        keys = [k for k in EN if k not in done]
        for start in range(0, len(keys), BATCH):
            batch = {k: EN[k] for k in keys[start:start + BATCH]}
            for _ in range(2):
                reply = model.complete(SYSTEM.format(language=language), json.dumps(batch, ensure_ascii=False),
                                       max_tokens=2000, timeout=90)
                found = model.json_object(reply)
                done.update({k: v for k, v in (found or {}).items()
                             if k in batch and isinstance(v, str) and placeholders(v) == placeholders(batch[k])})
                batch = {k: v for k, v in batch.items() if k not in done}
                if not batch:
                    break
        path.write_text(json.dumps({k: done[k] for k in EN if k in done}, ensure_ascii=False, indent=2) + "\n",
                        encoding="utf-8")
        print(code, f"{len(done)}/{len(EN)} translated; missing:", sorted(set(EN) - set(done)))


if __name__ == "__main__":
    main()
