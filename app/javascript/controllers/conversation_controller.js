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
    "uploadProgress",
    "uploadProgressText",
    "uploadProgressBar"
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
    
    // Listen for Turbo Stream insertions and scroll to bottom
    this.element.addEventListener('turbo:before-stream-render', () => {
      setTimeout(() => this.scrollToBottom(), 100)
    })
  }

  disconnect() {
    // Cleanup is handled by Turbo automatically
  }

  scrollToBottom() {
    this.messagesTarget.scrollTop = this.messagesTarget.scrollHeight
  }

  async sendMessage(event) {
    event.preventDefault()
    
    const messageText = this.messageInputTarget.value.trim()
    if (!messageText) return

    // Disable form while sending
    this.submitButtonTarget.disabled = true
    this.messageInputTarget.disabled = true

    try {
      // Get user's private keys from IndexedDB using device_key_id
      console.log('Getting private keys for device key ID:', this.currentDeviceKeyIdValue)
      const keys = await cryptoManager.getPrivateKey(this.currentDeviceKeyIdValue)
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
    const files = Array.from(event.target.files)
    if (!files.length) return

    // Validate file sizes
    const maxSize = 100 * 1024 * 1024 // 100MB
    const oversizedFiles = files.filter(file => file.size > maxSize)
    if (oversizedFiles.length > 0) {
      alert(`Files too large: ${oversizedFiles.map(f => f.name).join(', ')}. Each file must be smaller than 100MB.`)
      return
    }

    this.submitButtonTarget.disabled = true
    this.showUploadProgress(files.length)

    try {
      // Get user's private keys using device_key_id
      const keys = await cryptoManager.getPrivateKey(this.currentDeviceKeyIdValue)
      if (!keys) {
        throw new Error("Private keys not found for this device.")
      }

      // Process each file
      const encryptedFiles = []
      const allEncryptedKeys = []
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        this.updateUploadProgress(i + 1, files.length, file.name)
        
        // Encrypt file
        const { encryptedData, aesKey } = await cryptoManager.encryptFile(file)
        
        // Encrypt AES key for ALL recipient device keys
        const encryptedKeys = []
        
        for (const deviceKey of this.otherUserDeviceKeysValue) {
          const recipientEncryptionKey = await cryptoManager.importPublicKey(deviceKey.encryption, 'RSA-OAEP')
          const encryptedAesKey = await cryptoManager.encryptAESKey(aesKey, recipientEncryptionKey)
          encryptedKeys.push({
            device_key_id: deviceKey.id,
            encrypted_aes_key: encryptedAesKey,
            file_index: i // Track which file this key is for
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
            encrypted_aes_key: encryptedAesKey,
            file_index: i // Track which file this key is for
          })
        }

        encryptedFiles.push(encryptedData)
        allEncryptedKeys.push(...encryptedKeys)
      }

      // Create signature for all files
      const fileNames = files.map(f => f.name).join(', ')
      const signature = await cryptoManager.signMessage(fileNames, keys.signingKey)

      // Create FormData with encrypted files
      const formData = new FormData()
      encryptedFiles.forEach((encryptedData, index) => {
        formData.append('message[encrypted_files][]', encryptedData, files[index].name)
      })
      formData.append('message[device_keys]', JSON.stringify(allEncryptedKeys))
      formData.append('message[signature]', signature)
      formData.append('message[encrypted_content]', '') // Empty for file messages

      console.log('Sending form data with files:', encryptedFiles.length)
      console.log('Device keys:', allEncryptedKeys.length)

      const response = await fetch(this.formTarget.action, {
        method: 'POST',
        body: formData,
        headers: {
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content,
          'Accept': 'application/json'
        }
      })

      if (response.ok) {
        // Clear file input
        this.fileInputTarget.value = ''
        this.hideUploadProgress()
        setTimeout(() => this.scrollToBottom(), 100)
      } else {
        // Handle JSON error responses
        console.error('Upload failed with status:', response.status)
        const data = await response.json()
        console.error('Server error response:', data)
        alert('Error sending files: ' + (data.errors ? data.errors.join(', ') : 'Unknown error'))
      }
    } catch (error) {
      console.error('Error sending files:', error)
      alert('Error sending files: ' + error.message)
    } finally {
      this.submitButtonTarget.disabled = false
      this.hideUploadProgress()
    }
  }

  showUploadProgress(totalFiles) {
    this.uploadProgressTarget.classList.remove('hidden')
    this.updateUploadProgress(0, totalFiles)
  }

  updateUploadProgress(current, total, fileName = '') {
    const progress = (current / total) * 100
    this.uploadProgressBarTarget.value = progress
    
    if (fileName) {
      this.uploadProgressTextTarget.textContent = `Uploading ${current} of ${total} files: ${fileName}`
    } else {
      this.uploadProgressTextTarget.textContent = `Uploading ${current} of ${total} files...`
    }
  }

  hideUploadProgress() {
    this.uploadProgressTarget.classList.add('hidden')
    this.uploadProgressBarTarget.value = 0
  }
}

