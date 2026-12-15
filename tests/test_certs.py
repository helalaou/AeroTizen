import json
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import pytest

from aerotizen import certs


def test_samsung_sign_in_rejects_an_unrelated_callback_and_accepts_the_matching_state(monkeypatch):
    monkeypatch.setattr(certs, "CALLBACK_PORT", 0)
    expected = {"access_token": "private-token", "userId": "account-id", "inputEmailID": "demo@example.com"}
    futures = []
    with ThreadPoolExecutor(max_workers=1) as browser:

        def callback(url):
            params = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
            assert len(params["state"][0]) >= 32
            redirect = params["redirect_uri"][0]

            def send():
                invalid = urllib.parse.urlencode(
                    {"state": "unrelated", "code": json.dumps(expected)}
                ).encode()
                with pytest.raises(urllib.error.HTTPError) as rejected:
                    urllib.request.urlopen(redirect, data=invalid, timeout=3)
                with rejected.value as response:
                    assert response.code == 400
                valid = urllib.parse.urlencode(
                    {"state": params["state"][0], "code": json.dumps(expected)}
                ).encode()
                with urllib.request.urlopen(redirect, data=valid, timeout=3) as response:
                    assert response.status == 200

            futures.append(browser.submit(send))
            return True

        monkeypatch.setattr(certs.webbrowser, "open", callback)
        assert certs.samsung_login(timeout=3) == expected
        futures[0].result(timeout=3)


def test_samsung_sign_in_timeout_closes_the_listener(monkeypatch):
    monkeypatch.setattr(certs, "CALLBACK_PORT", 0)
    monkeypatch.setattr(certs.webbrowser, "open", lambda _: True)
    with pytest.raises(SystemExit, match="did not complete"):
        certs.samsung_login(timeout=0)


@pytest.mark.parametrize(
    ("privilege", "issuer"),
    [("public", "VD DEVELOPER Public CA Class"), ("partner", "VD DEVELOPER Partner CA Class")],
)
def test_profile_requests_the_privilege_and_chains_its_distributor_ca(
    tmp_path, monkeypatch, privilege, issuer
):
    import datetime

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives.serialization import pkcs12
    from cryptography.x509.oid import NameOID

    issuer_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    fields_seen = []

    def issue(csr_pem):
        """Stand in for Samsung's CA: certify the CSR's own key."""
        request = x509.load_pem_x509_csr(csr_pem)
        now = datetime.datetime.now(datetime.timezone.utc)
        cert = (
            x509.CertificateBuilder()
            .subject_name(request.subject)
            .issuer_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "test CA")]))
            .public_key(request.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now)
            .not_valid_after(now + datetime.timedelta(days=1))
            .sign(issuer_key, hashes.SHA256())
        )
        return cert.public_bytes(serialization.Encoding.PEM)

    def post(url, fields, filename, csr):
        fields_seen.append((url, dict(fields)))
        if url == certs.DIST_V1_URL:
            return b"<profile/>"
        return issue(csr)

    monkeypatch.setattr(certs, "_post", post)
    out = tmp_path / "profile"
    auth = {"access_token": "t", "userId": "u"}
    certs.create_profile("DUID", str(out), auth=auth, privilege=privilege)

    distributor_fields = [f for url, f in fields_seen if url != certs.AUTHOR_URL]
    assert [f["privilege_level"] for f in distributor_fields] == [privilege, privilege]
    password = (out / "password.txt").read_text().encode()
    _, _, chain = pkcs12.load_key_and_certificates((out / "distributor.p12").read_bytes(), password)
    assert chain[0].subject.get_attributes_for_oid(NameOID.COMMON_NAME)[0].value == issuer


def test_profile_rejects_an_unknown_privilege(tmp_path):
    with pytest.raises(ValueError, match="Unknown certificate privilege"):
        certs.create_profile(
            "DUID", str(tmp_path), auth={"access_token": "t", "userId": "u"}, privilege="platform"
        )
