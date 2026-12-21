import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildVapidAuthHeader,
  encryptWebPushPayload,
  fromBase64Url,
  generateVapidKeyPair,
  hashTokenKey,
  toBase64Url,
} from "../../src/services/push.js";

describe("push notification cryptography & helpers", () => {
  it("generates a valid P-256 VAPID keypair and signs verifiable ES256 VAPID JWTs", () => {
    const { publicKey, privateKey } = generateVapidKeyPair();
    expect(fromBase64Url(publicKey).length).toBe(65);
    expect(fromBase64Url(publicKey)[0]).toBe(0x04);
    expect(fromBase64Url(privateKey).length).toBe(32);

    const header = buildVapidAuthHeader(
      "https://web.push.apple.com/QABCD1234",
      "mailto:contact@campussphere.app",
      publicKey,
      privateKey,
      1_700_000_000,
    );

    expect(header.startsWith("vapid t=")).toBe(true);
    expect(header).toContain(`, k=${publicKey}`);

    const token = header.slice("vapid t=".length, header.indexOf(", k="));
    const [h, p, s] = token.split(".");
    expect(h).toBeTruthy();
    expect(p).toBeTruthy();
    expect(fromBase64Url(s).length).toBe(64);

    const claims = JSON.parse(fromBase64Url(p).toString("utf8"));
    expect(claims.aud).toBe("https://web.push.apple.com");
    expect(claims.sub).toBe("mailto:contact@campussphere.app");
    expect(claims.exp).toBe(1_700_000_000 + 12 * 60 * 60);

    // Verify ES256 signature using public key
    const rawPub = fromBase64Url(publicKey);
    const verifyKey = crypto.createPublicKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: toBase64Url(rawPub.subarray(1, 33)),
        y: toBase64Url(rawPub.subarray(33, 65)),
      },
      format: "jwk",
    });
    const valid = crypto.verify(
      "sha256",
      Buffer.from(`${h}.${p}`, "utf8"),
      { key: verifyKey, dsaEncoding: "ieee-p1363" },
      fromBase64Url(s),
    );
    expect(valid).toBe(true);
  });

  it("encrypts payloads into valid RFC 8291 aes128gcm binary format", () => {
    const clientEcdh = crypto.createECDH("prime256v1");
    clientEcdh.generateKeys();
    const p256dh = toBase64Url(clientEcdh.getPublicKey());
    const auth = toBase64Url(crypto.randomBytes(16));

    const payload = JSON.stringify({ title: "Sphera", body: "Ta fiche est prête !" });
    const encrypted = encryptWebPushPayload(payload, p256dh, auth);

    // Header layout: salt(16) + rs(4) + idlen(1) + asPublic(65) = 86 bytes + ciphertext + 16-byte tag
    expect(encrypted.length).toBeGreaterThan(86 + 16);
    expect(encrypted.readUInt32BE(16)).toBe(4096);
    expect(encrypted[20]).toBe(65);
    expect(encrypted[21]).toBe(0x04);
  });

  it("produces deterministic prefixed token keys", () => {
    const k1 = hashTokenKey("web", "https://fcm.googleapis.com/fcm/send/abc");
    const k2 = hashTokenKey("web", "  https://fcm.googleapis.com/fcm/send/abc  ");
    const k3 = hashTokenKey("fcm", "https://fcm.googleapis.com/fcm/send/abc");

    expect(k1).toBe(k2);
    expect(k1.startsWith("web:")).toBe(true);
    expect(k3.startsWith("fcm:")).toBe(true);
    expect(k1).not.toBe(k3);
  });
});
