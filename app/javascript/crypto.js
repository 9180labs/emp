// Web Crypto API wrapper for E2EE messaging

const CRYPTO_CONFIG = {
  RSA_KEY_SIZE: 4096,
  RSA_HASH: 'SHA-256',
  AES_KEY_SIZE: 256,
  AES_IV_SIZE: 12, // 96 bits for GCM
  SIGNATURE_HASH: 'SHA-256'
};

// IndexedDB storage for private keys
const DB_NAME = 'SecureMessagingKeys';
const DB_VERSION = 1;
const STORE_NAME = 'keys';

class CryptoManager {
  constructor() {
    this.db = null;
    this.dbPromise = null; // Track pending initialization
  }

  async initDB() {
    // If already initialized, return the existing DB
    if (this.db) {
      return this.db;
    }
    
    // If initialization is in progress, wait for it
    if (this.dbPromise) {
      return this.dbPromise;
    }
    
    // Start new initialization
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error);
      };
      
      request.onsuccess = () => {
        this.db = request.result;
        this.dbPromise = null;
        resolve(this.db);
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
    });
    
    return this.dbPromise;
  }

  // Generate RSA-OAEP key pair for encryption/decryption
  async generateKeyPair() {
    const keyPair = await window.crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        modulusLength: CRYPTO_CONFIG.RSA_KEY_SIZE,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: CRYPTO_CONFIG.RSA_HASH,
      },
      true, // extractable
      ['encrypt', 'decrypt']
    );

    return keyPair;
  }

  // Generate RSA-PSS key pair for signing
  async generateSigningKeyPair() {
    const keyPair = await window.crypto.subtle.generateKey(
      {
        name: 'RSA-PSS',
        modulusLength: CRYPTO_CONFIG.RSA_KEY_SIZE,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: CRYPTO_CONFIG.SIGNATURE_HASH,
      },
      true,
      ['sign', 'verify']
    );

    return keyPair;
  }

  // Export public key to PEM format
  async exportPublicKey(key) {
    const exported = await window.crypto.subtle.exportKey('spki', key);
    const exportedAsString = String.fromCharCode.apply(null, new Uint8Array(exported));
    const exportedAsBase64 = window.btoa(exportedAsString);
    const pemKey = `-----BEGIN PUBLIC KEY-----\n${exportedAsBase64}\n-----END PUBLIC KEY-----`;
    return pemKey;
  }

  // Import public key from PEM format
  async importPublicKey(pemKey, keyType = 'RSA-OAEP') {
    const pemHeader = '-----BEGIN PUBLIC KEY-----';
    const pemFooter = '-----END PUBLIC KEY-----';
    const pemContents = pemKey.substring(pemHeader.length, pemKey.length - pemFooter.length);
    const binaryString = window.atob(pemContents.trim());
    const bytes = new Uint8Array(binaryString.length);
    
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const algorithm = keyType === 'RSA-PSS' 
      ? { name: 'RSA-PSS', hash: CRYPTO_CONFIG.SIGNATURE_HASH }
      : { name: 'RSA-OAEP', hash: CRYPTO_CONFIG.RSA_HASH };

    const usage = keyType === 'RSA-PSS' ? ['verify'] : ['encrypt'];

    return await window.crypto.subtle.importKey(
      'spki',
      bytes.buffer,
      algorithm,
      true,
      usage
    );
  }

  // Store private key in IndexedDB
  async storePrivateKey(userId, encryptionKey, signingKey) {
    if (!this.db) await this.initDB();

    const exportedEncryptionKey = await window.crypto.subtle.exportKey('pkcs8', encryptionKey);
    const exportedSigningKey = await window.crypto.subtle.exportKey('pkcs8', signingKey);

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put({
        id: userId,
        encryptionKey: exportedEncryptionKey,
        signingKey: exportedSigningKey
      });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // Retrieve private key from IndexedDB
  async getPrivateKey(userId) {
    console.log('[CryptoManager] Getting private key for userId:', userId);
    if (!this.db) {
      console.log('[CryptoManager] DB not initialized, initializing...');
      await this.initDB();
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(userId);

      request.onsuccess = async () => {
        if (request.result) {
          console.log('[CryptoManager] ✓ Found keys in IndexedDB for userId:', userId);
          const encryptionKey = await window.crypto.subtle.importKey(
            'pkcs8',
            request.result.encryptionKey,
            { name: 'RSA-OAEP', hash: CRYPTO_CONFIG.RSA_HASH },
            true,
            ['decrypt']
          );

          const signingKey = await window.crypto.subtle.importKey(
            'pkcs8',
            request.result.signingKey,
            { name: 'RSA-PSS', hash: CRYPTO_CONFIG.SIGNATURE_HASH },
            true,
            ['sign']
          );

          resolve({ encryptionKey, signingKey });
        } else {
          console.warn('[CryptoManager] ✗ No keys found in IndexedDB for userId:', userId);
          resolve(null);
        }
      };
      request.onerror = () => {
        console.error('[CryptoManager] Error retrieving keys:', request.error);
        reject(request.error);
      };
    });
  }

  // Get all stored keys from IndexedDB
  async getAllStoredKeys() {
    if (!this.db) {
      await this.initDB();
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        console.log('[CryptoManager] Found', request.result.length, 'stored keys');
        resolve(request.result || []);
      };
      request.onerror = () => {
        console.error('[CryptoManager] Error retrieving all keys:', request.error);
        reject(request.error);
      };
    });
  }

  // Generate AES key for message encryption
  async generateAESKey() {
    return await window.crypto.subtle.generateKey(
      {
        name: 'AES-GCM',
        length: CRYPTO_CONFIG.AES_KEY_SIZE,
      },
      true,
      ['encrypt', 'decrypt']
    );
  }

  // Encrypt message content with AES key
  async encryptMessage(message, aesKey) {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);
    const iv = window.crypto.getRandomValues(new Uint8Array(CRYPTO_CONFIG.AES_IV_SIZE));

    const encrypted = await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      aesKey,
      data
    );

    // Combine IV and encrypted data
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);

    return window.btoa(String.fromCharCode.apply(null, combined));
  }

  // Encrypt AES key with recipient's RSA public key
  async encryptAESKey(aesKey, recipientPublicKey) {
    const exportedKey = await window.crypto.subtle.exportKey('raw', aesKey);
    const encrypted = await window.crypto.subtle.encrypt(
      {
        name: 'RSA-OAEP',
      },
      recipientPublicKey,
      exportedKey
    );

    return window.btoa(String.fromCharCode.apply(null, new Uint8Array(encrypted)));
  }

  // Sign message with sender's private key
  async signMessage(message, signingKey) {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);

    const signature = await window.crypto.subtle.sign(
      {
        name: 'RSA-PSS',
        saltLength: 32,
      },
      signingKey,
      data
    );

    return window.btoa(String.fromCharCode.apply(null, new Uint8Array(signature)));
  }

  // Decrypt AES key with private RSA key
  async decryptAESKey(encryptedKey, privateKey) {
    const binaryString = window.atob(encryptedKey);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const decryptedKey = await window.crypto.subtle.decrypt(
      {
        name: 'RSA-OAEP',
      },
      privateKey,
      bytes.buffer
    );

    return await window.crypto.subtle.importKey(
      'raw',
      decryptedKey,
      'AES-GCM',
      true,
      ['decrypt']
    );
  }

  // Decrypt message with AES key
  async decryptMessage(encryptedMessage, aesKey) {
    const binaryString = window.atob(encryptedMessage);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const iv = bytes.slice(0, CRYPTO_CONFIG.AES_IV_SIZE);
    const data = bytes.slice(CRYPTO_CONFIG.AES_IV_SIZE);

    const decrypted = await window.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      aesKey,
      data
    );

    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  }

  // Verify message signature
  async verifySignature(message, signature, senderPublicKey) {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);

    const binaryString = window.atob(signature);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    return await window.crypto.subtle.verify(
      {
        name: 'RSA-PSS',
        saltLength: 32,
      },
      senderPublicKey,
      bytes.buffer,
      data
    );
  }

  // Encrypt file
  async encryptFile(file) {
    const aesKey = await this.generateAESKey();
    const arrayBuffer = await file.arrayBuffer();
    const iv = window.crypto.getRandomValues(new Uint8Array(CRYPTO_CONFIG.AES_IV_SIZE));

    const encrypted = await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      aesKey,
      arrayBuffer
    );

    // Combine IV and encrypted data
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);

    return {
      encryptedData: new Blob([combined], { type: 'application/octet-stream' }),
      aesKey: aesKey
    };
  }

  // Decrypt file
  async decryptFile(encryptedBlob, aesKey) {
    const arrayBuffer = await encryptedBlob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    
    const iv = bytes.slice(0, CRYPTO_CONFIG.AES_IV_SIZE);
    const data = bytes.slice(CRYPTO_CONFIG.AES_IV_SIZE);

    const decrypted = await window.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      aesKey,
      data
    );

    return decrypted;
  }
}

// Export singleton instance
export const cryptoManager = new CryptoManager();
console.log('CryptoManager initialized');

// Debug helper: List all keys in IndexedDB
async function listAllKeys() {
  await cryptoManager.initDB();
  const db = cryptoManager.db;
  const transaction = db.transaction(['keys'], 'readonly');
  const store = transaction.objectStore('keys');
  
  return new Promise((resolve, reject) => {
    const request = store.getAllKeys();
    request.onsuccess = () => {
      console.log('All keys in IndexedDB:', request.result);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

// Auto-migration: Check for pending key migration on every page load
(async function autoMigrateKeys() {
  console.log('=== AUTO KEY MIGRATION CHECK ===');
  
  // Debug: List all keys
  await listAllKeys();
  
  const pendingEmail = sessionStorage.getItem('pendingKeyMigration');
  if (!pendingEmail) {
    console.log('No pending key migration');
    return;
  }

  console.log('Found pending migration for:', pendingEmail);

  // Get device key ID from meta tag
  const deviceKeyIdMeta = document.querySelector('meta[name="device-key-id"]');
  if (!deviceKeyIdMeta) {
    console.log('No device key ID meta tag found - user not logged in yet or device key not created');
    return;
  }

  const deviceKeyId = String(deviceKeyIdMeta.content);
  const tempUserId = `temp_${pendingEmail}`;

  console.log('Migrating from:', tempUserId, '→ to device key:', deviceKeyId);

  try {
    // Initialize DB
    await cryptoManager.initDB();

    // Get temp keys
    const tempKeys = await cryptoManager.getPrivateKey(tempUserId);
    if (!tempKeys) {
      console.error('❌ No temp keys found for:', tempUserId);
      sessionStorage.removeItem('pendingKeyMigration');
      return;
    }

    console.log('✓ Found temp keys');

    // Store under device key ID
    await cryptoManager.storePrivateKey(deviceKeyId, tempKeys.encryptionKey, tempKeys.signingKey);
    console.log('✓ Stored under device key ID:', deviceKeyId);

    // Verify
    const verifyKeys = await cryptoManager.getPrivateKey(deviceKeyId);
    if (!verifyKeys) {
      console.error('❌ Verification failed - keys not found after storage');
      return;
    }
    console.log('✓ Verification passed');

    // Delete temp keys
    const db = cryptoManager.db;
    const transaction = db.transaction(['keys'], 'readwrite');
    const store = transaction.objectStore('keys');
    await new Promise((resolve, reject) => {
      const request = store.delete(tempUserId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    console.log('✓ Deleted temp keys');

    // Clear migration flag
    sessionStorage.removeItem('pendingKeyMigration');
    console.log('✅ KEY MIGRATION COMPLETE');
  } catch (error) {
    console.error('❌ Migration failed:', error);
  }

  console.log('=== END AUTO KEY MIGRATION ===');
})();

