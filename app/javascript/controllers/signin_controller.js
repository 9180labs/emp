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
      // Get the device key ID from the meta tag (set after successful login)
      const deviceKeyIdMeta = document.querySelector('meta[name="device-key-id"]')
      if (!deviceKeyIdMeta) {
        console.log('No device key ID meta tag found - user not logged in yet or device key not created')
        return
      }

      const deviceKeyId = deviceKeyIdMeta.content
      const tempUserId = `temp_${email}`

      console.log('Migrating keys from temp storage to device key ID:', deviceKeyId)

      // Get keys from temp storage
      const keys = await cryptoManager.getPrivateKey(tempUserId)
      if (!keys) {
        console.log('No temp keys found for migration')
        return
      }

      // Store under device key ID (not user ID)
      await cryptoManager.storePrivateKey(deviceKeyId, keys.encryptionKey, keys.signingKey)
      console.log('Keys migrated successfully to device key ID:', deviceKeyId)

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

  async checkAndGenerateDeviceKeys() {
    try {
      // Check if we already have keys for this device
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
      return allKeys.length > 0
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

