"""Restrict the legacy URL audit endpoint to the owner's own HTTPS website."""
from urllib.parse import urlsplit, urlunsplit

def validate_extract_url(value: str) -> str:
    if len(value) > 2048 or "\\" in value or any(ord(c) <= 32 or ord(c) == 127 for c in value):
        raise ValueError("Invalid URL")
    parsed = urlsplit(value)
    if parsed.scheme.lower() != "https" or parsed.netloc.lower() not in {
        "thenitishkr.in", "www.thenitishkr.in"
    }:
        raise ValueError("Only the thenitishkr.in HTTPS website can be audited")
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path or "/", parsed.query, ""))
