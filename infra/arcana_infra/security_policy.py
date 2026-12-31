"""What the pages may load. Without any CDK import: the end-to-end tests use it too."""

# Cover Art Archive answers with a redirection to the servers of archive.org.
COVERS = "https://coverartarchive.org https://archive.org https://*.archive.org"


def security_policy(login_url: str) -> str:
    policy = {
        "default-src": "'none'",
        "script-src": "'self'",
        "style-src": "'self'",
        "img-src": f"'self' data: {COVERS}",
        "manifest-src": "'self'",
        "worker-src": "'self'",
        # The service worker fetches the covers to keep them.
        "connect-src": f"'self' {login_url} {COVERS}",
        "base-uri": "'none'",
        "form-action": "'none'",
        "frame-ancestors": "'none'",
    }
    return "; ".join(f"{name} {value}" for name, value in policy.items())
