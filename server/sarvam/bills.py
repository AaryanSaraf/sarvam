"""Document AI: a photo or PDF of a bill in, its lines out. The file is passed on and not kept."""

import json
import time

from server.sarvam import PATIENT, SarvamProblem, client, explained, spending

_MONEY = {"type": "number"}
SCHEMA = {
    "type": "object",
    "properties": {
        "place": {"type": "string", "description": "Name of the restaurant or shop, printed at the top"},
        "items": {
            "type": "array",
            "description": "Every line for food, drink or goods, in printed order. Leave out subtotals, "
            "taxes, charges, discounts, round-off and totals.",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string", "description": "Name of the item as printed"},
                    "quantity": {
                        "type": "number",
                        "description": "Quantity ordered. Null if none is printed",
                    },
                    "rate": _MONEY | {"description": "Price for one, in INR. Null if not printed"},
                    "amount": _MONEY
                    | {"description": "Price for the whole line, in INR: the last number on the line"},
                },
            },
        },
        "charges": {
            "type": "array",
            "description": "Every line that is added to the items: tax, CGST, SGST, IGST, VAT, service "
            "charge, packing, delivery, tip. Leave out subtotals, discounts, round-off, the total and "
            "suggested tips.",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string", "description": "Label as printed"},
                    "amount": _MONEY | {"description": "Amount in INR, not the percentage"},
                },
            },
        },
        "discounts": {
            "type": "array",
            "description": "Every line that is taken off: discount, coupon, offer. Empty if there are none.",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string", "description": "Label as printed"},
                    "amount": _MONEY | {"description": "Amount taken off in INR, not the percentage"},
                },
            },
        },
        "round_off": _MONEY | {"description": "Round-off, with its sign. Null if there is none"},
        "total": _MONEY
        | {"description": "Final amount to pay: grand total, net amount or amount payable, after every tax"},
    },
}

NOT_READ = "That couldn't be read. Try a flatter, brighter photo with the whole bill in it."
LONGEST_WAIT = 120


def read_bill(file: bytes, content_type: str) -> dict:
    name = {"application/pdf": "bill.pdf", "image/png": "bill.png"}.get(content_type, "bill.jpg")
    with explained():
        api = client().doc_ai
        job = api.extract(
            file=[(name, file, content_type)],
            schema=json.dumps(SCHEMA),
            output_format="json",
            request_options=PATIENT | {"timeout_in_seconds": 60},
        ).job_id
        give_up = time.monotonic() + LONGEST_WAIT
        while (now := api.get_status(job_id=job)).status.lower() not in (
            "completed",
            "partially_completed",
        ):
            if now.status.lower() in ("failed", "rejected"):
                raise SarvamProblem(NOT_READ)
            if time.monotonic() > give_up:
                raise SarvamProblem("Reading the bill took too long. Try again.")
            time.sleep(1)
        spending.add((now.usage and now.usage.pages_processed or 1) * spending.BILL_PAGE)
        result = api.get_results(job_id=job, request_options=PATIENT).result
    if hasattr(result, "model_dump"):
        result = result.model_dump()
    if not isinstance(result, dict):
        raise SarvamProblem(NOT_READ)
    return result
