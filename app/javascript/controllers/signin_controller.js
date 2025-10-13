import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  static targets = ["publicEncryptionKey", "publicSigningKey", "submit"]
  
  async connect() {
    // Check if we need to migrate keys from temp storage after registration
    const pendingEmail = sessionStorage.getItem('pendingKeyMigration')
    
    if (pendingEmail) {
      await this.migrateKeys(pendingEmail)
      sessionStorage.removeItem('pendingKeyMigration')
    }
    
    // Check if we need to generate device keys for this new device
    await this.checkAndGenerateDeviceKeys()
    
    // Add form submission handler to ensure keys are ready
    this.element.addEventListener('submit', this.handleSubmit.bind(this))
  }

  async migrateKeys(email) {
    try {
      console.log('Starting key migration for email:', email)
      
      // Wait for device key ID to be available using Promise-based approach
      const deviceKeyId = await this.waitForDeviceKeyId()
      
      if (!deviceKeyId) {
        console.log('No device key ID found - user not logged in yet or device key not created')
        return
      }

      const tempUserId = `temp_${email}`
      console.log('Migrating keys from temp storage to device key ID:', deviceKeyId)
      console.log('Temp user ID:', tempUserId)

      // Get keys from temp storage
      const keys = await cryptoManager.getPrivateKey(tempUserId)
      if (!keys) {
        console.log('No temp keys found for migration')
        return
      }
      
      console.log('Found temp keys, migrating to device key ID:', deviceKeyId)

      // Store under device key ID (not user ID)
      await cryptoManager.storePrivateKey(deviceKeyId, keys.encryptionKey, keys.signingKey)
      console.log('Keys migrated successfully to device key ID:', deviceKeyId)

      // Verify the migration worked
      const verifyKeys = await cryptoManager.getPrivateKey(deviceKeyId)
      if (verifyKeys) {
        console.log('✓ Migration verification successful')
      } else {
        console.error('❌ Migration verification failed - keys not found after storage')
      }

      // Clean up temp storage
      await cryptoManager.initDB()
      const db = cryptoManager.db
      const transaction = db.transaction(['keys'], 'readwrite')
      const store = transaction.objectStore('keys')
      store.delete(tempUserId)

      console.log('Temp keys cleaned up')
    } catch (error) {
      console.error('Error migrating keys:', error)
    }
  }

  async waitForDeviceKeyId() {
    return new Promise((resolve) => {
      // Check if already available
      const existingMeta = document.querySelector('meta[name="device-key-id"]')
      if (existingMeta && existingMeta.content) {
        console.log('Device key ID already available:', existingMeta.content)
        resolve(existingMeta.content)
        return
      }

      console.log('Waiting for device key ID meta tag...')
      
      // Use MutationObserver to watch for meta tag changes
      const observer = new MutationObserver((mutations) => {
        const deviceKeyIdMeta = document.querySelector('meta[name="device-key-id"]')
        if (deviceKeyIdMeta && deviceKeyIdMeta.content) {
          console.log('Device key ID meta tag found:', deviceKeyIdMeta.content)
          observer.disconnect()
          resolve(deviceKeyIdMeta.content)
        }
      })

      // Start observing
      observer.observe(document.head, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['content']
      })

      // Fallback timeout (optional, for safety)
      setTimeout(() => {
        observer.disconnect()
        console.log('Timeout waiting for device key ID')
        resolve(null)
      }, 5000) // 5 second timeout
    })
  }

  async checkAndGenerateDeviceKeys() {
    try {
      // Check if we already have keys for this specific user/device
      const hasExistingKeys = await this.hasExistingDeviceKeys()
      
      if (hasExistingKeys) {
        console.log('Device keys already exist for this device')
        return
      }

      console.log('No device keys found, generating new keys for this device...')
      await this.generateDeviceKeys()
    } catch (error) {
      console.error('Error checking/generating device keys:', error)
    }
  }

  async hasExistingDeviceKeys() {
    try {
      // Check if we have any keys stored in IndexedDB
      const allKeys = await cryptoManager.getAllStoredKeys()
      console.log('Checking for existing device keys. Found keys:', allKeys.length)
      console.log('All stored keys:', allKeys.map(key => key.id || 'unknown'))
      
      // For sign-in, we should always generate new keys since we don't know
      // which device key ID will be assigned yet. The key migration will handle
      // storing them under the correct device key ID.
      // Only skip if we're on a page that already has a device key ID (like after login)
      const existingDeviceKeyId = document.querySelector('meta[name="device-key-id"]')
      if (existingDeviceKeyId && existingDeviceKeyId.content) {
        // We're already logged in with a device key, check if keys exist for this device
        const deviceKeyId = existingDeviceKeyId.content
        const hasKeysForThisDevice = allKeys.some(key => key.id === deviceKeyId)
        console.log('Already logged in with device key:', deviceKeyId, 'Has keys for this device:', hasKeysForThisDevice)
        return hasKeysForThisDevice
      }
      
      // For sign-in page, always generate new keys
      console.log('On sign-in page, will generate new keys')
      return false
    } catch (error) {
      console.error('Error checking existing keys:', error)
      return false
    }
  }

  async generateDeviceKeys() {
    try {
      console.log('Generating device keys for sign-in...')
      
      // Generate encryption key pair
      const encryptionKeyPair = await cryptoManager.generateKeyPair()
      
      // Generate signing key pair
      const signingKeyPair = await cryptoManager.generateSigningKeyPair()

      // Export public keys
      const publicEncryptionKey = await cryptoManager.exportPublicKey(encryptionKeyPair.publicKey)
      const publicSigningKey = await cryptoManager.exportPublicKey(signingKeyPair.publicKey)

      // Set the public keys in hidden fields
      this.publicEncryptionKeyTarget.value = publicEncryptionKey
      this.publicSigningKeyTarget.value = publicSigningKey
      
      console.log('Device keys generated and set in form')
      console.log('Public encryption key set:', publicEncryptionKey.substring(0, 60) + '...')
      console.log('Public signing key set:', publicSigningKey.substring(0, 60) + '...')
      
      // Store private keys temporarily (will be migrated after successful login)
      const emailField = this.element.querySelector('input[type="email"]')
      const email = emailField?.value
      console.log('Email field value:', email)
      
      if (email) {
        const tempUserId = `temp_${email}`
        await cryptoManager.storePrivateKey(tempUserId, encryptionKeyPair.privateKey, signingKeyPair.privateKey)
        sessionStorage.setItem('pendingKeyMigration', email)
        console.log('Private keys stored temporarily for migration after login with temp ID:', tempUserId)
      } else {
        console.warn('No email found, cannot store private keys temporarily')
      }
    } catch (error) {
      console.error('Error generating device keys:', error)
    }
  }

  async handleSubmit(event) {
    console.log('Sign-in form submission detected')
    
    // Check if we have public keys set
    if (!this.publicEncryptionKeyTarget.value || !this.publicSigningKeyTarget.value) {
      console.log('No public keys found, generating them now...')
      
      // Prevent form submission
      event.preventDefault()
      
      // Generate keys
      await this.generateDeviceKeys()
      
      // Wait a moment for keys to be set
      await new Promise(resolve => setTimeout(resolve, 100))
      
      // Check again
      if (this.publicEncryptionKeyTarget.value && this.publicSigningKeyTarget.value) {
        console.log('Keys generated, submitting form...')
        this.element.submit()
      } else {
        console.error('Failed to generate keys for form submission')
        alert('Error generating encryption keys. Please try again.')
      }
    } else {
      console.log('Public keys already present, allowing form submission')
    }
  }
}

