"""Outgoing email: sign-up verification codes and password reset links.

Sends through Resend's HTTP API or any SMTP server (e.g. Gmail with an app
password), chosen by config.EMAIL_BACKEND. In development with neither set up,
the email is printed to the server log instead.
"""
import html
import json
import logging
import smtplib
import ssl
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import parseaddr

from .. import config

log = logging.getLogger("findit.email")


class EmailError(RuntimeError):
    pass


def _layout(heading: str, intro: str, body_html: str, footer: str) -> str:
    """Simple inline-styled email in the site's blue and yellow."""
    return f"""<!doctype html><html><body style="margin:0;background:#eef2fb;font-family:Arial,Helvetica,sans-serif;color:#0f1a3f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:#1f4fe0;padding:20px 28px">
<span style="display:inline-block;width:34px;height:34px;line-height:34px;text-align:center;border-radius:10px;background:#0f1a3f;color:#f5b800;font-weight:800;font-size:18px">F</span>
<span style="color:#ffffff;font-weight:700;font-size:18px;vertical-align:middle;margin-left:8px">FindIt</span>
</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:22px">{heading}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#334155">{intro}</p>
{body_html}
<p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#64748b">{footer}</p>
</td></tr></table></td></tr></table></body></html>"""


def send_email(to: str, subject: str, text: str, html_body: str) -> None:
    backend = config.EMAIL_BACKEND
    if backend == "console":
        log.warning("EMAIL (not sent, no email provider configured)\nTo: %s\nSubject: %s\n\n%s", to, subject, text)
        return
    if backend == "none":
        raise EmailError("Email sending is not configured on this server.")
    try:
        if backend == "resend":
            req = urllib.request.Request(
                "https://api.resend.com/emails",
                data=json.dumps({"from": config.EMAIL_FROM, "to": [to], "subject": subject,
                                 "text": text, "html": html_body}).encode(),
                headers={"Authorization": f"Bearer {config.RESEND_API_KEY}", "Content-Type": "application/json",
                         "User-Agent": "findit/1.0"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=15) as r:
                r.read()
        else:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = config.EMAIL_FROM
            msg["To"] = to
            msg.set_content(text)
            msg.add_alternative(html_body, subtype="html")
            ctx = ssl.create_default_context()
            if config.SMTP_PORT == 465:
                server = smtplib.SMTP_SSL(config.SMTP_HOST, config.SMTP_PORT, timeout=15, context=ctx)
            else:
                server = smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=15)
                server.starttls(context=ctx)
            with server:
                if config.SMTP_USER:
                    server.login(config.SMTP_USER, config.SMTP_PASSWORD)
                server.send_message(msg, from_addr=parseaddr(config.EMAIL_FROM)[1] or config.SMTP_USER)
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        log.error("Resend rejected email to %s: %s %s", to, e.code, detail)
        raise EmailError("Could not send the email. Please try again later.") from e
    except Exception as e:  # network, auth, TLS ...
        log.exception("Sending email to %s failed", to)
        raise EmailError("Could not send the email. Please try again later.") from e


def send_verification_code(to: str, name: str, code: str) -> None:
    mins = config.VERIFY_CODE_MINUTES
    text = (f"Hi {name},\n\nYour FindIt verification code is {code}\n\n"
            f"It expires in {mins} minutes. If you didn't create a FindIt account, ignore this email.")
    body = (f'<div style="font-size:34px;font-weight:800;letter-spacing:10px;text-align:center;'
            f'background:#fff7d6;border:2px solid #f5b800;border-radius:14px;padding:16px 0;color:#0f1a3f">{code}</div>')
    send_email(to, f"{code} is your FindIt verification code", text,
               _layout("Confirm your email", f"Hi {html.escape(name)}, enter this code on FindIt to finish signing up.",
                       body, f"The code expires in {mins} minutes. If you didn't create a FindIt account, you can ignore this email."))


def send_password_reset(to: str, name: str, link: str) -> None:
    mins = config.RESET_LINK_MINUTES
    text = (f"Hi {name},\n\nSomeone asked to reset the password for your FindIt account.\n"
            f"Open this link to choose a new password:\n{link}\n\n"
            f"The link expires in {mins} minutes and works once. If it wasn't you, ignore this email; "
            f"your password stays the same.")
    safe = html.escape(link, quote=True)
    body = (f'<p style="text-align:center;margin:0"><a href="{safe}" style="display:inline-block;background:#f5b800;'
            f'color:#0f1a3f;font-weight:700;text-decoration:none;padding:14px 26px;border-radius:12px">Choose a new password</a></p>'
            f'<p style="margin:18px 0 0;font-size:12px;color:#64748b;word-break:break-all">Or paste this link into your browser:<br>{safe}</p>')
    send_email(to, "Reset your FindIt password", text,
               _layout("Reset your password", f"Hi {html.escape(name)}, someone asked to reset the password for your FindIt account.",
                       body, f"The link expires in {mins} minutes and works once. If it wasn't you, ignore this email and your password stays the same."))
