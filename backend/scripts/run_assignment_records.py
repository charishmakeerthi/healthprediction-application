"""Submit the 10 supplied assignment records to a RUNNING API, exactly as written in the PDF.

    python scripts/run_assignment_records.py                 # create + list
    python scripts/run_assignment_records.py --with-ai       # also generate AI remarks (needs GEMINI_API_KEY)
    python scripts/run_assignment_records.py --list          # only list what is stored

Used for verification; the web UI performs the same calls.
"""
import argparse
import json
import sys
from pathlib import Path

import httpx

RECORDS = Path(__file__).resolve().parent.parent / "data" / "assignment_records.json"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://localhost:8000")
    ap.add_argument("--with-ai", action="store_true")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()

    with httpx.Client(base_url=args.base_url, timeout=90) as api:
        if not args.list:
            for rec in json.loads(RECORDS.read_text()):
                test = rec.pop("test")
                r = api.post("/patients", json=rec)
                body = r.json()
                if r.status_code == 201:
                    outcome = f"SAVED as #{body['id']}"
                    if args.with_ai:
                        ai = api.post(f"/patients/{body['id']}/generate-remarks")
                        outcome += f" | AI: {ai.json().get('risk_status') or ai.json().get('code')}"
                else:
                    reasons = "; ".join(e["message"] for e in body.get("errors", [])) or body["detail"]
                    outcome = f"REJECTED ({r.status_code}) {reasons}"
                print(f"Test {test:>2} {rec['full_name']:<14} -> {outcome}")
        print("\nStored records:")
        for p in api.get("/patients", params={"page_size": 100}).json()["items"][::-1]:
            print(f"  #{p['id']:<3}{p['full_name']:<14}{p['date_of_birth']}  {p['email']:<22}"
                  f"{p['glucose']:g}/{p['haemoglobin']:g}/{p['cholesterol']:g}  remarks={'yes' if p['remarks'] else 'no'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
