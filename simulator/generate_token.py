
import secrets
import hashlib

token = secrets.token_urlsafe(32)

token_hash = hashlib.sha256(
    token.encode("utf-8")
).hexdigest()

print("AmanziWatch Sensor Credentials")
print("-" * 40)
print("Sensor token:", token)
print("Token hash:", token_hash)
