"""The page a friend sees when they open a payment link. This and the one an
invite opens are plain pages, so they open at once on any phone. It shows one amount, and nothing else
about anyone's ledger."""

import re
import secrets
from html import escape
from pathlib import Path
from urllib.parse import quote, urlencode

import segno
from fastapi import APIRouter
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from server.db import Db
from server.models import Friend, Payment, PaymentLink, User
from server.splits.replies import rupees

router = APIRouter(include_in_schema=False)
FONT = Path(__file__).parent / "static" / "anek-latin.woff2"
UPI_ID = re.compile(r"[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}")

HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
}


def new_link(db: Session, user: User, friend: Friend, amount: int) -> PaymentLink:
    link = PaymentLink(
        token=secrets.token_urlsafe(16),
        user_id=user.id,
        friend_id=friend.id,
        amount=amount,
        name=user.name,
        upi_id=user.upi_id,
    )
    db.add(link)
    return link


def upi(link: PaymentLink) -> str:
    """What every UPI app understands, as an address or as a QR code."""
    whole, part = divmod(link.amount, 100)
    about = {"pn": link.name, "am": f"{whole}.{part:02}", "cu": "INR", "tn": "PaiSay"}
    return f"upi://pay?pa={link.upi_id}&{urlencode(about, quote_via=quote)}"


@router.get("/pay/font.woff2")
def font() -> FileResponse:
    return FileResponse(FONT, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/pay/{token}")
def page(token: str, db: Db) -> HTMLResponse:
    link = db.get(PaymentLink, token)
    if not link:
        body = "<h1>This link doesn't work</h1><p>Ask your friend to send it again.</p>"
        return HTMLResponse(web_page("PaiSay", body), 404, HEADERS)
    name, amount = escape(link.name), rupees(link.amount)
    since = select(func.sum(Payment.amount)).where(
        Payment.user_id == link.user_id,
        Payment.paid_by == link.friend_id,
        Payment.paid_to.is_(None),
        Payment.created_at >= link.created_at,
    )
    if (db.scalar(since) or 0) >= link.amount:
        body = (
            f"<h1>Paid</h1><p class=amount>{amount}</p><p>{name} has noted that you paid this. Thank you.</p>"
        )
        return HTMLResponse(web_page(f"Paid {amount}", body), headers=HEADERS)
    address = escape(upi(link))
    qr = segno.make(upi(link), error="m").svg_data_uri(scale=6, border=2, dark="#17140f", light="#ffffff")
    body = f"""<h1>Pay {name}</h1>
<p class=amount>{amount}</p>
<a class="button phone" href="{address}">Pay with a UPI app</a>
<img src="{qr}" alt="UPI QR code to pay {name} {amount}">
<p><span class=phone>Or scan this from another phone.</span><span class=computer>Scan this with a UPI app on your phone.</span></p>
<p class=id>UPI ID<br><strong>{escape(link.upi_id)}</strong></p>
<p class=small>Check the name in your UPI app before you pay. {name} hears about it from you, not from this page.</p>"""
    return HTMLResponse(web_page(f"Pay {name} {amount}", body), headers=HEADERS)


def web_page(title: str, body: str) -> str:
    return f"""<!doctype html>
<html lang=en>
<meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<title>{title}</title>
<style>
@font-face {{ font-family: Anek; src: url(/pay/font.woff2) format("woff2"); font-weight: 100 800; font-stretch: 75% 125% }}
body {{ margin: 0; background: #faf7f0; color: #17140f; font: 17px/24px Anek, system-ui, sans-serif }}
main {{ max-width: 390px; margin: 0 auto; padding: 24px 20px 40px; box-sizing: border-box }}
.brand {{ display: flex; align-items: center; gap: 10px; font-size: 21px; font-weight: 700; margin-bottom: 40px }}
h1 {{ margin: 0; font-size: 19px; line-height: 24px; font-weight: 600; overflow-wrap: anywhere }}
.amount {{ margin: 6px 0 22px; font-size: clamp(52px, 20vw, 82px); line-height: 1.05; font-weight: 700; font-stretch: 108%; letter-spacing: -.025em; font-variant-numeric: tabular-nums }}
.button {{ display: flex; align-items: center; justify-content: center; min-height: 68px; border-radius: 34px; background: #f0b429; color: #12100d; font-size: 21px; font-weight: 600; text-decoration: none }}
.button:active {{ background: #d99e18 }}
.quiet {{ min-height: 56px; margin-top: 10px; background: #f0ebe0; font-size: 18px }}
.quiet:active {{ background: #cfc6b4 }}
.button:focus-visible {{ outline: 3px solid #17140f; outline-offset: 3px }}
img {{ display: block; width: 220px; height: 220px; margin: 32px auto 8px; border-radius: 20px; background: #fff }}
.computer {{ display: none }}
@media (hover: hover) and (pointer: fine) {{ .phone {{ display: none }} .computer {{ display: inline }} }}
img + p {{ text-align: center; margin: 0; color: #6a6256 }}
.id {{ margin: 26px 0 0; padding-top: 18px; border-top: 1px dashed #cfc6b4; color: #6a6256; overflow-wrap: anywhere }}
.id strong {{ color: #17140f; font-weight: 600; user-select: all }}
.small {{ margin: 18px 0 0; font-size: 15px; line-height: 20px; color: #6a6256 }}
</style>
<main>
<div class=brand><svg width=32 height=32 viewBox="0 0 32 32" aria-hidden=true><circle cx=16 cy=16 r=16 fill="#f0b429"/><path d="M0 16h7l3-7 5 15 4-11 2.5 3H32" fill=none stroke="#12100d" stroke-width=2.25 stroke-linejoin=round /></svg>PaiSay</div>
{body}
</main>"""
