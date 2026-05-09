from __future__ import annotations

from html import escape
from typing import Any

from app.core.exceptions import InternalErrorException


def _citation_text(citation: dict[str, Any]) -> str:
    source = escape(str(citation.get("source_document") or "Knowledge base"))
    page = citation.get("page")
    section = citation.get("section")
    details = []
    if page:
        details.append(f"Page {escape(str(page))}")
    if section:
        details.append(escape(str(section)))
    suffix = f" ({' · '.join(details)})" if details else ""
    return f"{source}{suffix}"


def render_content_html(content: dict[str, Any], *, include_answer_key: bool = True) -> str:
    title = escape(str(content.get("title") or "Generated Material"))
    body: list[str] = [f"<h1>{title}</h1>"]
    if content.get("summary"):
        body.append(f"<p>{escape(str(content['summary']))}</p>")
        citations = content.get("citations") or []
        if citations:
            body.append("<h2>Sources</h2><ul>")
            body.extend(f"<li>{_citation_text(c)}</li>" for c in citations if isinstance(c, dict))
            body.append("</ul>")
    questions = content.get("questions") or []
    if questions:
        body.append("<ol>")
        for question in questions:
            if not isinstance(question, dict):
                continue
            body.append("<li>")
            body.append(f"<p><strong>{escape(str(question.get('question') or ''))}</strong></p>")
            options = question.get("options")
            if isinstance(options, list):
                body.append('<ol type="A">')
                body.extend(f"<li>{escape(str(option))}</li>" for option in options)
                body.append("</ol>")
            citations = question.get("citations") or []
            if citations:
                body.append("<p><em>Sources: ")
                body.append("; ".join(_citation_text(c) for c in citations if isinstance(c, dict)))
                body.append("</em></p>")
            body.append("</li>")
        body.append("</ol>")
        if include_answer_key:
            body.append("<h2>Answer Key</h2><ol>")
            for question in questions:
                if isinstance(question, dict):
                    answer = question.get("correct_answer") or question.get("answer") or ""
                    body.append(f"<li>{escape(str(answer))}</li>")
            body.append("</ol>")
    return (
        '<!doctype html><html><head><meta charset="utf-8"><style>'
        "@page{size:A4;margin:24mm}body{font-family:Arial,sans-serif;color:#111827}"
        "h1{font-size:24px}h2{font-size:18px;margin-top:24px}li{margin-bottom:10px}"
        "</style></head><body>"
        + "".join(body)
        + "</body></html>"
    )


def render_pdf_bytes(content: dict[str, Any], *, include_answer_key: bool = True) -> bytes:
    try:
        from weasyprint import HTML
    except Exception as exc:
        raise InternalErrorException("PDF rendering is unavailable") from exc
    return HTML(
        string=render_content_html(content, include_answer_key=include_answer_key)
    ).write_pdf()
