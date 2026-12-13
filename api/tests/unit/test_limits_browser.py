"""The browser needs to see 429s from every alias, including on cross-origin requests."""

from fastapi.testclient import TestClient


def test_alias_budget_and_browser_retry(monkeypatch):
    from main import app
    from middleware import rate_limiter

    monkeypatch.setattr(rate_limiter, "_limiter", rate_limiter.RateLimiter())
    client = TestClient(app)
    origin = "https://gravix-preview.vercel.app"
    headers = {"Origin": origin}
    for endpoints in [("/specify", "/api/spec", "/api/specify"),
                      ("/analyze", "/api/failure-analysis", "/api/analyze")]:
        for i in range(10):
            path = endpoints[i % len(endpoints)]
            preflight = client.options(path, headers={
                **headers, "Access-Control-Request-Method": "POST",
            })
            assert preflight.status_code == 200
            # No token, no work performed. The request still counts against the IP.
            assert client.post(path, headers=headers, json={}).status_code in (401, 403, 422)
        response = client.post(endpoints[0], headers=headers, json={})
        assert response.status_code == 429
        assert response.json()["retry_after"] == int(response.headers["Retry-After"]) == 60
        assert response.headers["Access-Control-Allow-Origin"] == origin
        assert "retry-after" in response.headers["Access-Control-Expose-Headers"].lower()
