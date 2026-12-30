import crypto from "crypto";

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const base32Decode = (base32) => {
    let bits = "";
    const clean = base32.toUpperCase().replace(/=+$/, "");
    for (const char of clean) {
        const val = base32Alphabet.indexOf(char);
        if (val === -1) continue;
        bits += val.toString(2).padStart(5, "0");
    }
    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
        bytes.push(parseInt(bits.slice(i, i + 8), 2));
    }
    return Buffer.from(bytes);
};

export const generateBase32Secret = (byteLength = 20) => {
    const randomBytes = crypto.randomBytes(byteLength);
    let secret = "";
    for (let i = 0; i < randomBytes.length; i++) {
        secret += base32Alphabet[randomBytes[i] % 32];
    }
    return secret;
};

export const generateTOTP = (secret, counterOffset = 0) => {
    const key = base32Decode(secret);
    const counter = Math.floor(Date.now() / 1000 / 30) + counterOffset;
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(BigInt(counter));
    const hmac = crypto.createHmac("sha1", key).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0xf;
    return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
};

export const verifyTOTP = (secret, token, window = 1) => {
    if (!secret || !token) return false;
    const cleanToken = String(token).trim();
    const tokenBuf = Buffer.from(cleanToken, "utf8");
    let matched = false;
    for (let offset = -window; offset <= window; offset++) {
        const expected = generateTOTP(secret, offset);
        const expectedBuf = Buffer.from(expected, "utf8");
        if (tokenBuf.length === expectedBuf.length && crypto.timingSafeEqual(expectedBuf, tokenBuf)) {
            matched = true;
        }
    }
    return matched;
};

export const generateTOTPUri = (email, secret, issuer = "Frontrow") => {
    const encodedIssuer = encodeURIComponent(issuer);
    const encodedAccount = encodeURIComponent(email);
    return `otpauth://totp/${encodedIssuer}:${encodedAccount}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
};
