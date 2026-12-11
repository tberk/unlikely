#!/usr/bin/env python3
"""Check _locales against English: same keys, same placeholders, store length limits,
and every key the code asks for exists. Exits non-zero on errors. Stdlib only."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIMITS = {"extName": 75, "extDescription": 132}  # Chrome Web Store title and summary
errors, warnings = [], []


def placeholders(entry):
    return {p.lower() for p in re.findall(r"\$([A-Za-z0-9_]+)\$", entry["message"])}


def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        errors.append(f"{path.relative_to(ROOT)}: {e}")
        return {}


en = load(ROOT / "_locales/en/messages.json")

for path in sorted(ROOT.glob("_locales/*/messages.json")):
    lang = path.parent.name
    messages = load(path)
    for key in sorted(set(messages) - set(en)):
        errors.append(f"{lang}: '{key}' is not in en")
    for key in sorted(set(en) - set(messages)):
        warnings.append(f"{lang}: '{key}' missing, falls back to English")
    for key, entry in messages.items():
        if key in en and placeholders(entry) != placeholders(en[key]):
            errors.append(f"{lang}: '{key}' placeholders differ from en")
        if key in LIMITS and len(entry["message"]) > LIMITS[key]:
            errors.append(f"{lang}: '{key}' is {len(entry['message'])} chars, limit {LIMITS[key]}")

# Keys the code refers to. Keys picked in a ternary aren't caught here, but they
# would show up as unused below if they were removed from the code.
code = "\n".join(p.read_text(encoding="utf-8") for p in [ROOT / "manifest.json", *sorted((ROOT / "src").glob("*.*"))])
used = set(re.findall(r"__MSG_(\w+)__", code))
used |= set(re.findall(r"data-i18n(?:-\w+)?=\"(\w+)\"", code))
used |= set(re.findall(r"\b(?:t|say|finish)\('(\w+)'", code))
used |= set(re.findall(r"error: '(\w+)'", code))
for key in sorted(used - set(en)):
    errors.append(f"code uses '{key}', which is not in en")
for key in sorted(en):
    if f"'{key}'" not in code and f'"{key}"' not in code and f"__MSG_{key}__" not in code:
        warnings.append(f"en: '{key}' looks unused")

for w in warnings:
    print(f"warning: {w}")
for e in errors:
    print(f"error: {e}")
print(f"{len(list(ROOT.glob('_locales/*/messages.json')))} locale(s), {len(en)} keys, {len(errors)} error(s), {len(warnings)} warning(s)")
sys.exit(1 if errors else 0)
