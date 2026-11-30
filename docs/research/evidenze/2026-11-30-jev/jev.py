"""First-pass offer screening via Vercel AI Gateway’s TypeSafe-compatible API. Python stdlib only."""
import argparse
import hashlib
import json
import math
import os
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ENDPOINT = "https://ai-gateway.vercel.sh/typesafe/v1/systemone"
MODEL = "typesafe-ai/jev-1.14.0"
THRESHOLD = 0.25
QUESTIONS = {
    "discount": {
        "type": "noul",
        "instructions": "Does receiving a discount, bonus or credit in these Italian energy offer notes require meeting a customer condition?",
        "criteria": {
            "true": "The text links an actual price benefit to a requirement, such as direct debit, electronic bills, timely payments, a particular sales channel, customer status, or another subscription.",
            "false": "No such link. Timing, length of supply or staying until month twelve, usage tier/quantity or merely signing the offered contract is insufficient. A list of accepted payment methods alone is insufficient.",
        },
    },
    "product": {
        "type": "noul",
        "instructions": "Do these Italian energy offer notes make access to the supply or to its advantageous price conditional on buying, activating, subscribing to, or already having a distinct product or service?",
        "criteria": {
            "true": "The customer must acquire or already hold something separate, for example solar panels, another utility supply, telephone, insurance, a card or membership. This may apply only for a discount.",
            "false": "Optional extras, gifts, bundled free features, merely switching suppliers or a distinct product mentioned without a requirement do not count. Payment method or electronic billing alone is not a separate product.",
        },
    },
}


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def fetch(state, key):
    payload = {"model": MODEL, "state": state, "questions": QUESTIONS}
    message = Request(ENDPOINT, json.dumps(payload, ensure_ascii=False).encode(), method="POST",
                      headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    for i in range(4):
        try:
            with urlopen(message, timeout=60) as response:
                return json.load(response)
        except HTTPError as exc:
            # Retry explicit rejection by the provider, not ambiguous transport outcomes.
            if exc.code not in (429, 529) or i == 3:
                raise RuntimeError(f"TypeSafe HTTP {exc.code}") from None
            time.sleep(2 ** (i + 1))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", type=Path, default=Path(__file__).with_name("sample.json"))
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("jev.json"))
    parser.add_argument("--key-file", type=Path, help="optional path to a securely supplied raw Vercel AI Gateway credential")
    args = parser.parse_args()
    raw_key = args.key_file.read_text().strip() if args.key_file else (os.environ.get("VERCEL_OIDC_TOKEN") or os.environ.get("AI_GATEWAY_API_KEY","")).strip()
    if not raw_key:
        parser.error("supply VERCEL_OIDC_TOKEN, AI_GATEWAY_API_KEY or --key-file")
    sample = json.loads(args.sample.read_text())
    records = json.loads(args.output.read_text()) if args.output.exists() else []
    config = fingerprint({"model": MODEL, "questions": QUESTIONS, "threshold": THRESHOLD})
    if len(sample) != len({r['id'] for r in sample}) or len(records) > len(sample):
        raise ValueError("Unexpected sample IDs or saved results")
    for i, offer in enumerate(sample):
        text = offer['text']
        if not isinstance(text, str) or not text.strip():
            raise ValueError(f"Empty offer text {offer['id']}")
        stamp = fingerprint(text)
        if i < len(records):
            old = records[i]
            if (old['id'], old['text_sha256'], old['config_sha256']) != (offer['id'], stamp, config):
                raise ValueError("Checkpoint belongs to another sample or policy")
            continue
        result = fetch(text, raw_key)
        if result.get("model") != MODEL:
            raise ValueError(f"Unexpected model {result.get('model')}")
        probabilities = {k: result['answers'][k]['noul'] for k in QUESTIONS}
        if any(type(p) not in (int,float) or not math.isfinite(p) or not 0 <= p <= 1 for p in probabilities.values()):
            raise ValueError("Invalid Noul response")
        records.append({"id": offer['id'], "route": max(probabilities.values()) >= THRESHOLD,
                        "probabilities": probabilities, "model": result['model'], "usage": result['usage'],
                        "gateway_cost_usd": result.get("provider_metadata", {}).get("gateway", {}).get("cost"),
                        "gateway_provider": result.get("provider_metadata", {}).get("gateway", {}).get("routing", {}).get("finalProvider"),
                        "text_sha256": stamp, "config_sha256": config})
        path = args.output.with_suffix(".tmp")
        path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n")
        path.replace(args.output)
    print(f"Processed {len(records)} offers; routed {sum(r['route'] for r in records)}")


if __name__ == "__main__":
    main()
