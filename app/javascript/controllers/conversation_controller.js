import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  static targets = [
    "messages", 
    "messageInput", 
    "encryptedContent", 
    "signature",
    "form",
    "submitButton",
    "fileInput",
    "scrollToBottom"
  ]
  
  static values = {
    id: String,
    currentUserId: String,
    currentDeviceKeyId: String,
    currentUserDeviceKeys: Array,
    otherUserDeviceKeys: Array
  }

  connect() {
    // Scroll to bottom of messages
    this.scrollToBottom()
    
    // Focus message input
    this.messageInputTarget.focus()
    
    // Setup scroll listener for auto-scroll behavior
    this.setupScrollListener()
    
    // Listen for Turbo Stream insertions and scroll to bottom
    this.element.addEventListener('turbo:before-stream-render', () => {
      if (this.autoScroll) {
        setTimeout(() => this.scrollToBottom(), 100)
      }
    })
  }

  disconnect() {
    // Cleanup is handled by Turbo automatically
  }

  scrollToBottom() {
    this.messagesTarget.scrollTop = this.messagesTarget.scrollHeight
  }

  setupScrollListener() {
    this.messagesTarget.addEventListener('scroll', this.handleScroll.bind(this))
    this.userScrolled = false
    this.autoScroll = true
  }

  handleScroll() {
    const { scrollTop, scrollHeight, clientHeight } = this.messagesTarget
    const isAtBottom = scrollTop + clientHeight >= scrollHeight - 10 // 10px threshold
    
    if (isAtBottom) {
      this.userScrolled = false
      this.autoScroll = true
      this.hideScrollToBottomButton()
    } else {
      this.userScrolled = true
      this.autoScroll = false
      this.showScrollToBottomButton()
    }
  }

  showScrollToBottomButton() {
    if (this.hasScrollToBottomTarget) {
      this.scrollToBottomTarget.classList.remove('hidden')
    }
  }

  hideScrollToBottomButton() {
    if (this.hasScrollToBottomTarget) {
      this.scrollToBottomTarget.classList.add('hidden')
    }
  }

  scrollToBottomButton() {
    this.scrollToBottom()
    this.hideScrollToBottomButton()
  }

  async sendMessage(event) {
    event.preventDefault()
    
    const messageText = this.messageInputTarget.value.trim()
    if (!messageText) return

    // Disable form while sending
    this.submitButtonTarget.disabled = true
    this.messageInputTarget.disabled = true

    try {
      // Get user's private keys from IndexedDB - try all available keys
      console.log('Getting private keys for device key ID:', this.currentDeviceKeyIdValue)
      
      // First try the current device key ID
      let keys = await cryptoManager.getPrivateKey(this.currentDeviceKeyIdValue)
      
      // If not found, try all stored keys
      if (!keys) {
        console.log('Keys not found for current device key ID, trying all stored keys...')
        const allStoredKeys = await cryptoManager.getAllStoredKeys()
        console.log('All stored keys:', allStoredKeys.map(key => key.id))
        
        for (const storedKey of allStoredKeys) {
          if (storedKey.id) {
            console.log('Trying stored key ID:', storedKey.id)
            keys = await cryptoManager.getPrivateKey(storedKey.id)
            if (keys) {
              console.log('✓ Found keys for stored key ID:', storedKey.id)
              break
            }
          }
        }
      }
      
      if (!keys) {
        throw new Error("Private keys not found for this device. Please sign out and sign in again.")
      }
      console.log('✓ Private keys found')

      // Generate AES key for this message
      const aesKey = await cryptoManager.generateAESKey()
      
      // Encrypt message with AES key
      const encryptedContent = await cryptoManager.encryptMessage(messageText, aesKey)
      
      // Sign the encrypted message
      const signature = await cryptoManager.signMessage(encryptedContent, keys.signingKey)

      // Encrypt AES key for ALL recipient device keys
      const recipientDeviceKeys = this.otherUserDeviceKeysValue
      console.log('Encrypting for', recipientDeviceKeys.length, 'recipient devices')
      
      const encryptedKeys = []
      
      // Encrypt for each recipient device
      for (const deviceKey of recipientDeviceKeys) {
        const recipientEncryptionKey = await cryptoManager.importPublicKey(deviceKey.encryption, 'RSA-OAEP')
        const encryptedAesKey = await cryptoManager.encryptAESKey(aesKey, recipientEncryptionKey)
        encryptedKeys.push({
          device_key_id: deviceKey.id,
          encrypted_aes_key: encryptedAesKey
        })
      }
      
      // Also encrypt for sender's current device (so sender can see their own message)
      const currentDeviceKey = this.currentUserDeviceKeysValue.find(
        dk => dk.id.toString() === this.currentDeviceKeyIdValue
      )
      
      if (currentDeviceKey) {
        const senderEncryptionKey = await cryptoManager.importPublicKey(currentDeviceKey.encryption, 'RSA-OAEP')
        const encryptedAesKey = await cryptoManager.encryptAESKey(aesKey, senderEncryptionKey)
        encryptedKeys.push({
          device_key_id: currentDeviceKey.id,
          encrypted_aes_key: encryptedAesKey
        })
      }

      // Submit via fetch with JSON
      const formData = new FormData()
      formData.append('message[encrypted_content]', encryptedContent)
      formData.append('message[signature]', signature)
      formData.append('message[device_keys]', JSON.stringify(encryptedKeys))
      
      const response = await fetch(this.formTarget.action, {
        method: 'POST',
        body: formData,
        headers: {
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content,
          'Accept': 'text/vnd.turbo-stream.html'
        }
      })

      if (response.ok) {
        // Clear input
        this.messageInputTarget.value = ''
        
        // Scroll to bottom
        setTimeout(() => this.scrollToBottom(), 100)
      } else {
        // Try to parse error response
        let errorMessage = 'Unknown error'
        try {
          const contentType = response.headers.get('content-type')
          if (contentType && contentType.includes('application/json')) {
            const data = await response.json()
            errorMessage = data.errors ? data.errors.join(', ') : data.error || 'Unknown error'
          } else {
            const text = await response.text()
            errorMessage = `Server error (${response.status}): ${text.substring(0, 100)}`
          }
        } catch (parseError) {
          errorMessage = `Server error (${response.status})`
        }
        alert('Error sending message: ' + errorMessage)
      }
    } catch (error) {
      console.error('Error sending message:', error)
      alert('Error sending message: ' + error.message)
    } finally {
      // Re-enable form
      this.submitButtonTarget.disabled = false
      this.messageInputTarget.disabled = false
      this.messageInputTarget.focus()
    }
  }

  async attachFile(event) {
    const file = event.target.files[0]
    if (!file) return

    this.submitButtonTarget.disabled = true

    try {
      // Get user's private keys - try all available keys
      console.log('Getting private keys for file attachment, device key ID:', this.currentDeviceKeyIdValue)
      
      // First try the current device key ID
      let keys = await cryptoManager.getPrivateKey(this.currentDeviceKeyIdValue)
      
      // If not found, try all stored keys
      if (!keys) {
        console.log('Keys not found for current device key ID, trying all stored keys...')
        const allStoredKeys = await cryptoManager.getAllStoredKeys()
        console.log('All stored keys:', allStoredKeys.map(key => key.id))
        
        for (const storedKey of allStoredKeys) {
          if (storedKey.id) {
            console.log('Trying stored key ID:', storedKey.id)
            keys = await cryptoManager.getPrivateKey(storedKey.id)
            if (keys) {
              console.log('✓ Found keys for stored key ID:', storedKey.id)
              break
            }
          }
        }
      }
      
      if (!keys) {
        throw new Error("Private keys not found for this device.")
      }

      // Encrypt file
      const { encryptedData, aesKey } = await cryptoManager.encryptFile(file)
      
      // Create signature
      const signature = await cryptoManager.signMessage(file.name, keys.signingKey)

      // Encrypt AES key for ALL recipient device keys
      const encryptedKeys = []
      
      for (const deviceKey of this.otherUserDeviceKeysValue) {
        const recipientEncryptionKey = await cryptoManager.importPublicKey(deviceKey.encryption, 'RSA-OAEP')
        const encryptedAesKey = await cryptoManager.encryptAESKey(aesKey, recipientEncryptionKey)
        encryptedKeys.push({
          device_key_id: deviceKey.id,
          encrypted_aes_key: encryptedAesKey
        })
      }
      
      // Also encrypt for sender's current device
      const currentDeviceKey = this.currentUserDeviceKeysValue.find(
        dk => dk.id.toString() === this.currentDeviceKeyIdValue
      )
      
      if (currentDeviceKey) {
        const senderEncryptionKey = await cryptoManager.importPublicKey(currentDeviceKey.encryption, 'RSA-OAEP')
        const encryptedAesKey = await cryptoManager.encryptAESKey(aesKey, senderEncryptionKey)
        encryptedKeys.push({
          device_key_id: currentDeviceKey.id,
          encrypted_aes_key: encryptedAesKey
        })
      }

      // Create FormData with encrypted file
      const formData = new FormData()
      formData.append('message[encrypted_file]', encryptedData, file.name)
      formData.append('message[device_keys]', JSON.stringify(encryptedKeys))
      formData.append('message[signature]', signature)
      formData.append('message[encrypted_content]', `[File: ${file.name}]`)

      const response = await fetch(this.formTarget.action, {
        method: 'POST',
        body: formData,
        headers: {
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content,
          'Accept': 'text/vnd.turbo-stream.html'
        }
      })

      if (response.ok) {
        // Clear file input
        this.fileInputTarget.value = ''
        setTimeout(() => this.scrollToBottom(), 100)
      } else {
        const data = await response.json()
        alert('Error sending file: ' + (data.errors ? data.errors.join(', ') : 'Unknown error'))
      }
    } catch (error) {
      console.error('Error sending file:', error)
      alert('Error sending file: ' + error.message)
    } finally {
      this.submitButtonTarget.disabled = false
    }
  }
}

