/**
 * Cryptography utilities for End-to-End Encryption (E2EE) in the Admission Portal.
 * Uses the Web Crypto API (supported in all modern browsers).
 */

// Helper: Convert ArrayBuffer to Base64 (highly optimized chunked version to prevent browser freeze and stack size exceeded errors)
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  let binary = '';
  const chunk = 16384; // Safe chunk size for String.fromCharCode.apply
  for (let i = 0; i < len; i += chunk) {
    const subArray = bytes.subarray(i, i + chunk);
    binary += String.fromCharCode.apply(null, subArray as unknown as number[]);
  }
  return btoa(binary);
}

// Helper: Convert Base64 to ArrayBuffer
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Generates a standard RSA-OAEP 2048-bit keypair for HR.
 */
export async function generateHRKeyPair(): Promise<{ publicKeyPem: string; privateKeyPem: string }> {
  const keyPair = await window.crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true, // extractable
    ["encrypt", "decrypt"]
  );

  // Export Public Key as SPKI PEM
  const exportedPublic = await window.crypto.subtle.exportKey("spki", keyPair.publicKey);
  const publicBase64 = arrayBufferToBase64(exportedPublic);
  const publicKeyPem = `-----BEGIN PUBLIC KEY-----\n${publicBase64.match(/.{1,64}/g)?.join("\n")}\n-----END PUBLIC KEY-----`;

  // Export Private Key as PKCS8 PEM
  const exportedPrivate = await window.crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
  const privateBase64 = arrayBufferToBase64(exportedPrivate);
  const privateKeyPem = `-----BEGIN PRIVATE KEY-----\n${privateBase64.match(/.{1,64}/g)?.join("\n")}\n-----END PRIVATE KEY-----`;

  return { publicKeyPem, privateKeyPem };
}

/**
 * Imports a Public Key from SPKI PEM string.
 */
export async function importPublicKey(pem: string): Promise<CryptoKey> {
  const pemHeader = "-----BEGIN PUBLIC KEY-----";
  const pemFooter = "-----END PUBLIC KEY-----";
  const cleanPem = pem.replace(/\r?\n|\r/g, "");
  const startIndex = cleanPem.indexOf(pemHeader) + pemHeader.length;
  const endIndex = cleanPem.indexOf(pemFooter);
  const pemContents = cleanPem.substring(startIndex, endIndex).trim().replace(/\s/g, "");
  const binaryDer = base64ToArrayBuffer(pemContents);

  return await window.crypto.subtle.importKey(
    "spki",
    binaryDer,
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["encrypt"]
  );
}

/**
 * Imports a Private Key from PKCS8 PEM string.
 */
export async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemHeader = "-----BEGIN PRIVATE KEY-----";
  const pemFooter = "-----END PRIVATE KEY-----";
  const cleanPem = pem.replace(/\r?\n|\r/g, "");
  const startIndex = cleanPem.indexOf(pemHeader) + pemHeader.length;
  const endIndex = cleanPem.indexOf(pemFooter);
  const pemContents = cleanPem.substring(startIndex, endIndex).trim().replace(/\s/g, "");
  const binaryDer = base64ToArrayBuffer(pemContents);

  return await window.crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["decrypt"]
  );
}

/**
 * Encrypts a file (ArrayBuffer) using client-generated AES-GCM 256.
 * The AES key is then encrypted with the HR's RSA Public Key.
 * Returns the encrypted payloads and IV.
 */
export async function encryptFileForHR(
  fileBuffer: ArrayBuffer,
  hrPublicKeyPem: string
): Promise<{ encryptedData: string; encryptedKey: string; iv: string }> {
  // 1. Generate random AES-256 key
  const aesKey = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );

  // 2. Generate random 12-byte IV (Initialization Vector)
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  // 3. Encrypt file contents with AES key
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    aesKey,
    fileBuffer
  );

  // 4. Export the AES key in 'raw' format
  const exportedAesKey = await window.crypto.subtle.exportKey("raw", aesKey);

  // 5. Import HR's RSA Public Key and encrypt the raw AES key
  const hrPublicKey = await importPublicKey(hrPublicKeyPem);
  const encryptedAesKeyBuffer = await window.crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    hrPublicKey,
    exportedAesKey
  );

  // 6. Convert everything to Base64
  return {
    encryptedData: arrayBufferToBase64(encryptedBuffer),
    encryptedKey: arrayBufferToBase64(encryptedAesKeyBuffer),
    iv: arrayBufferToBase64(iv)
  };
}

/**
 * Decrypts a document encrypted payload using HR's RSA Private Key.
 */
export async function decryptFileWithHRPrivateKey(
  encryptedData: string,
  encryptedKey: string,
  iv: string,
  hrPrivateKeyPem: string
): Promise<ArrayBuffer> {
  // 1. Import HR's Private Key
  const hrPrivateKey = await importPrivateKey(hrPrivateKeyPem);

  // 2. Decrypt the AES key using HR's Private Key
  const encryptedKeyBuffer = base64ToArrayBuffer(encryptedKey);
  const decryptedKeyRaw = await window.crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    hrPrivateKey,
    encryptedKeyBuffer
  );

  // 3. Import the decrypted AES key as a CryptoKey
  const aesKey = await window.crypto.subtle.importKey(
    "raw",
    decryptedKeyRaw,
    { name: "AES-GCM", length: 256 },
    true,
    ["decrypt"]
  );

  // 4. Decrypt the file contents with the AES key
  const encryptedFileBuffer = base64ToArrayBuffer(encryptedData);
  const ivBuffer = base64ToArrayBuffer(iv);

  return await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(ivBuffer) },
    aesKey,
    encryptedFileBuffer
  );
}

/**
 * Verifies if a Private Key corresponds to a Public Key by encrypting and decrypting a test payload.
 */
export async function verifyKeyPairCorrespondence(publicKeyPem: string, privateKeyPem: string): Promise<boolean> {
  try {
    const pubKey = await importPublicKey(publicKeyPem);
    const privKey = await importPrivateKey(privateKeyPem);

    const testMessage = new TextEncoder().encode("E2EE_KEY_VERIFICATION");
    const encrypted = await window.crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      pubKey,
      testMessage
    );

    const decrypted = await window.crypto.subtle.decrypt(
      { name: "RSA-OAEP" },
      privKey,
      encrypted
    );

    const decoded = new TextDecoder().decode(decrypted);
    return decoded === "E2EE_KEY_VERIFICATION";
  } catch (err) {
    console.warn("Key correspondence check failed:", err);
    return false;
  }
}

