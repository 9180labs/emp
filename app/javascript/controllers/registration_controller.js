import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  static targets = ["publicEncryptionKey", "publicSigningKey", "submit"]

  connect() {
    console.log('Registration controller connected')
    this.keysGenerated = false
  }

  async submit(event) {
    console.log('Registration form submit event triggered')
    console.log('Keys already generated?', this.keysGenerated)
    
    // If keys are already generated, allow form submission
    if (this.keysGenerated) {
      console.log('Keys already generated, allowing form submission')
      return
    }
    
    // Prevent form submission until keys are generated
    event.preventDefault()
    console.log('Prevented default, starting key generation...')

    // Disable submit button and show loading state
    this.submitTarget.disabled = true
    this.submitTarget.textContent = 'Generating encryption keys...'
    
    const statusEl = document.getElementById('key-generation-status')
    if (statusEl) {
      statusEl.style.display = 'block'
    }

    try {
      // Generate encryption key pair
      const encryptionKeyPair = await cryptoManager.generateKeyPair()
      
      // Generate signing key pair
      const signingKeyPair = await cryptoManager.generateSigningKeyPair()

      // Export public keys
      const publicEncryptionKey = await cryptoManager.exportPublicKey(encryptionKeyPair.publicKey)
      const publicSigningKey = await cryptoManager.exportPublicKey(signingKeyPair.publicKey)

      // Set the public keys in separate hidden fields
      this.publicEncryptionKeyTarget.value = publicEncryptionKey
      this.publicSigningKeyTarget.value = publicSigningKey
      console.log('Public encryption key set:', publicEncryptionKey.substring(0, 60) + '...')
      console.log('Public signing key set:', publicSigningKey.substring(0, 60) + '...')

      // Store private keys in IndexedDB (we'll use email as temporary ID until user is created)
      const emailField = this.element.querySelector('input[type="email"]')
      const email = emailField.value
      const tempUserId = `temp_${email}`

      console.log('Email field value:', email)
      console.log('Temp user ID for storage:', tempUserId)
      console.log('Storing private keys in IndexedDB...')
      
      await cryptoManager.storePrivateKey(
        tempUserId,
        encryptionKeyPair.privateKey,
        signingKeyPair.privateKey
      )

      console.log('✓ Keys stored in IndexedDB under:', tempUserId)

      // Store email for later key migration
      sessionStorage.setItem('pendingKeyMigration', email)
      console.log('✓ Set pendingKeyMigration in sessionStorage:', email)
      console.log('SessionStorage pendingKeyMigration:', sessionStorage.getItem('pendingKeyMigration'))

      // Mark that keys have been generated
      this.keysGenerated = true
      console.log('Keys generated successfully, resubmitting form...')
      
      // Re-enable the button
      this.submitTarget.disabled = false
      this.submitTarget.textContent = 'Create Account & Generate Keys'
      
      // Hide status
      if (statusEl) {
        statusEl.style.display = 'none'
      }
      
      // Now submit the form properly with Turbo
      this.element.requestSubmit()
    } catch (error) {
      console.error('Error generating keys:', error)
      
      // Re-enable submit button
      this.submitTarget.disabled = false
      this.submitTarget.textContent = 'Create Account & Generate Keys'
      
      if (statusEl) {
        statusEl.style.display = 'none'
      }

      // Show error message
      alert('Error generating encryption keys. Please try again. ' + error.message)
    }
  }
}

