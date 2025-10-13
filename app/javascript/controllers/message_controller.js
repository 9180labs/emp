import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  static targets = [
    "decryptedContent", 
    "verificationStatus",
    "filesContainer",
    "fileItem"
  ]
  
  static values = {
    encryptedContent: String,
    deviceKeys: Array,
    signature: String,
    senderId: String,
    senderDeviceKeys: Array,
    currentUserId: String,
    currentDeviceKeyId: String,
    isFromCurrentUser: Boolean,
    filesAttached: Boolean,
    filesData: Array
  }

  async connect() {
    console.log('[MessageController] Connecting, will try all available device keys')
    
    // Add a small delay to ensure DOM is settled for streamed messages
    setTimeout(async () => {
      await this.decryptAndVerify()
    }, 100)
  }

  async decryptAndVerify() {
    try {
      console.log('[MessageController] Starting decryption, trying both participants\' device keys')
      
      // Get device key IDs from meta tag and conversation container
      const deviceKeyIdMeta = document.querySelector('meta[name="device-key-id"]')
      const conversationEl = document.querySelector('[data-controller="conversation"]')
      const conversationDeviceKeyId = conversationEl?.dataset.conversationCurrentDeviceKeyIdValue
      const currentUserId = conversationEl?.dataset.conversationCurrentUserIdValue
      const otherUserId = conversationEl?.dataset.conversationOtherUserIdValue
      
      console.log('[MessageController] Debug info:')
      console.log('  - currentDeviceKeyIdValue:', this.currentDeviceKeyIdValue)
      console.log('  - meta tag content:', deviceKeyIdMeta?.content)
      console.log('  - conversation device key ID:', conversationDeviceKeyId)
      console.log('  - current user ID:', currentUserId)
      console.log('  - other user ID:', otherUserId)
      console.log('  - deviceKeysValue:', this.deviceKeysValue)
      console.log('  - Available device key IDs in message:', this.deviceKeysValue.map(dk => dk.device_key_id))
      
      // Get all possible device key IDs to try
      const possibleDeviceKeyIds = [
        this.currentDeviceKeyIdValue,
        deviceKeyIdMeta?.content,
        conversationDeviceKeyId
      ].filter(Boolean)
      
      // Also try all device keys that are available in the message
      const messageDeviceKeyIds = this.deviceKeysValue.map(dk => dk.device_key_id.toString())
      
      // Combine and deduplicate
      const deviceKeyIds = [...new Set([...possibleDeviceKeyIds, ...messageDeviceKeyIds])]
      
      console.log('[MessageController] Trying device key IDs:', deviceKeyIds)
      
      let decryptionSuccessful = false
      let decryptedMessage = null
      let successfulDeviceKeyId = null
      
      // Try each device key ID until one works
      for (const deviceKeyId of deviceKeyIds) {
        if (!deviceKeyId) continue
        
        console.log('[MessageController] Trying device key ID:', deviceKeyId)
        
        // First check if there's an encrypted AES key for this device
        console.log('[MessageController] Looking for device key data for device:', deviceKeyId)
        console.log('[MessageController] Available device keys:', this.deviceKeysValue.map(dk => dk.device_key_id))
        
        const deviceKeyData = this.deviceKeysValue.find(
          dk => dk.device_key_id.toString() === deviceKeyId
        )
        
        if (!deviceKeyData) {
          console.log('[MessageController] No encrypted AES key found for device:', deviceKeyId)
          continue
        }
        
        console.log('[MessageController] Found encrypted AES key for device:', deviceKeyId)
        
        const keys = await cryptoManager.getPrivateKey(deviceKeyId)
        if (!keys) {
          console.log('[MessageController] No private keys found for device:', deviceKeyId)
          continue
        }
        
        console.log('[MessageController] Found private keys for device:', deviceKeyId)
        
        try {
          // Decrypt the AES key with our private key
          const aesKey = await cryptoManager.decryptAESKey(deviceKeyData.encrypted_aes_key, keys.encryptionKey)
          
          // For file messages, we don't need to decrypt content
          if (this.filesAttachedValue) {
            console.log('[MessageController] File message - skipping content decryption')
            decryptedMessage = '[Files attached]'
          } else {
            // Decrypt the message content
            decryptedMessage = await cryptoManager.decryptMessage(this.encryptedContentValue, aesKey)
          }
          
          console.log('[MessageController] Successfully decrypted with device key:', deviceKeyId)
          console.log('[MessageController] Decrypted message:', decryptedMessage)
          decryptionSuccessful = true
          successfulDeviceKeyId = deviceKeyId
          break
        } catch (error) {
          console.log('[MessageController] Decryption failed with device key:', deviceKeyId, error)
          continue
        }
      }
      
      if (!decryptionSuccessful) {
        console.log('[MessageController] Failed to decrypt with any device key')
        if (this.deviceKeysValue.length === 0) {
          console.log('[MessageController] No device keys available for this message')
          this.decryptedContentTarget.innerHTML = '<span class="text-warning">⚠️ No encryption keys available</span>'
          this.verificationStatusTarget.innerHTML = '<span class="text-warning">No keys</span>'
        } else {
          this.decryptedContentTarget.innerHTML = '<span class="text-error">⚠️ Decryption failed</span>'
          this.verificationStatusTarget.innerHTML = '<span class="text-error">Decryption failed</span>'
        }
        return
      }
      
      // Determine message positioning based on sender
      const isFromCurrentUser = this.determineMessageOwnership()
      console.log('[MessageController] Message ownership - isFromCurrentUser:', isFromCurrentUser)
      
      // Update the message positioning
      this.updateMessagePosition(isFromCurrentUser)
      
      // Display decrypted message or files
      if (this.filesAttachedValue) {
        console.log('[MessageController] Displaying decrypted files:', this.filesDataValue)
        await this.displayFiles()
      } else {
        console.log('[MessageController] Displaying decrypted message:', decryptedMessage)
        this.decryptedContentTarget.textContent = decryptedMessage
      }
      
      // Verify signature
      await this.verifySignature()
    } catch (error) {
      console.error('Error decrypting message:', error)
      this.decryptedContentTarget.innerHTML = '<span class="text-error">⚠️ Decryption failed</span>'
      this.verificationStatusTarget.innerHTML = '<span class="text-error">Error</span>'
    }
  }

  async verifySignature() {
    try {
      // Use the first device key's signing key (they should all be from the same user)
      if (!this.senderDeviceKeysValue || this.senderDeviceKeysValue.length === 0) {
        this.verificationStatusTarget.innerHTML = '<span class="text-warning">No signature key</span>'
        return
      }

      const senderDeviceKey = this.senderDeviceKeysValue[0]
      const senderSigningKey = await cryptoManager.importPublicKey(senderDeviceKey.signing, 'RSA-PSS')
      
      // Verify signature using the encrypted content (not decrypted)
      const isValid = await cryptoManager.verifySignature(
        this.encryptedContentValue,
        this.signatureValue,
        senderSigningKey
      )

      if (isValid) {
        this.verificationStatusTarget.innerHTML = `
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 inline text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          Verified
        `
      } else {
        this.verificationStatusTarget.innerHTML = '<span class="text-warning">⚠️ Signature invalid</span>'
      }
    } catch (error) {
      console.error('Error verifying signature:', error)
      this.verificationStatusTarget.innerHTML = '<span class="text-error">Verify error</span>'
    }
  }

  determineMessageOwnership() {
    // Get current user ID from conversation container
    const conversationEl = document.querySelector('[data-controller="conversation"]')
    const currentUserId = conversationEl?.dataset.conversationCurrentUserIdValue
    const senderId = this.senderIdValue
    
    console.log('[MessageController] Current user ID:', currentUserId)
    console.log('[MessageController] Sender ID:', senderId)
    
    const isFromCurrentUser = currentUserId && senderId && currentUserId.toString() === senderId.toString()
    console.log('[MessageController] Is from current user:', isFromCurrentUser)
    
    return isFromCurrentUser
  }

  updateMessagePosition(isFromCurrentUser) {
    const messageContainer = this.element
    const chatContainer = messageContainer.querySelector('.chat')
    
    console.log('[MessageController] Updating position - isFromCurrentUser:', isFromCurrentUser)
    
    if (isFromCurrentUser) {
      // Message from current user - align right
      messageContainer.className = messageContainer.className.replace('justify-start', 'justify-end')
      if (chatContainer) {
        chatContainer.className = chatContainer.className.replace('chat-start', 'chat-end')
        // Add primary bubble styling
        const bubble = chatContainer.querySelector('.chat-bubble')
        if (bubble) {
          bubble.classList.add('chat-bubble-primary')
        }
      }
    } else {
      // Message from other user - align left
      messageContainer.className = messageContainer.className.replace('justify-end', 'justify-start')
      if (chatContainer) {
        chatContainer.className = chatContainer.className.replace('chat-end', 'chat-start')
        // Remove primary bubble styling
        const bubble = chatContainer.querySelector('.chat-bubble')
        if (bubble) {
          bubble.classList.remove('chat-bubble-primary')
        }
      }
    }
  }

  async displayFiles() {
    if (!this.filesContainerTarget) return

    // Clear existing content
    this.filesContainerTarget.innerHTML = ''

    for (let i = 0; i < this.filesDataValue.length; i++) {
      const fileData = this.filesDataValue[i]
      const fileItem = document.createElement('div')
      fileItem.className = 'flex items-center gap-2 p-2 border border-base-300 rounded'
      fileItem.setAttribute('data-message-target', 'fileItem')
      fileItem.setAttribute('data-file-index', i)

      // File icon
      const icon = document.createElement('div')
      icon.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
        </svg>
      `

      // File info
      const fileInfo = document.createElement('div')
      fileInfo.className = 'flex-1'
      fileInfo.innerHTML = `
        <div class="font-medium">${fileData.filename}</div>
        <div class="text-xs text-base-content/70">${this.formatFileSize(fileData.byte_size)}</div>
      `

      // Download button
      const downloadBtn = document.createElement('button')
      downloadBtn.className = 'btn btn-sm btn-ghost'
      downloadBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        Download
      `
      downloadBtn.addEventListener('click', () => this.downloadFile(i))

      // Image preview for image files
      if (fileData.content_type.startsWith('image/')) {
        const preview = document.createElement('div')
        preview.className = 'mt-2'
        preview.innerHTML = '<div class="loading loading-spinner loading-sm"></div>'
        fileItem.appendChild(preview)
        
        // Decrypt and show image preview
        this.decryptAndShowImage(i, preview)
      }

      fileItem.appendChild(icon)
      fileItem.appendChild(fileInfo)
      fileItem.appendChild(downloadBtn)
      this.filesContainerTarget.appendChild(fileItem)
    }
  }

  async decryptAndShowImage(fileIndex, previewElement) {
    try {
      console.log(`[MessageController] Decrypting image for file index: ${fileIndex}`)
      console.log(`[MessageController] Files data:`, this.filesDataValue)
      console.log(`[MessageController] Device keys:`, this.deviceKeysValue)
      
      // Get the encrypted file blob from ActiveStorage
      const fileData = this.filesDataValue[fileIndex]
      console.log(`[MessageController] File data for index ${fileIndex}:`, fileData)
      
      const response = await fetch(`/rails/active_storage/blobs/${fileData.id}`)
      if (!response.ok) {
        throw new Error(`Failed to fetch file blob: ${response.status}`)
      }
      const encryptedBlob = await response.blob()
      console.log(`[MessageController] Fetched encrypted blob, size: ${encryptedBlob.size}`)

      // Find the AES key for this specific file using file_index
      const deviceKeyData = this.deviceKeysValue.find(dk => 
        dk.device_key_id.toString() === this.currentDeviceKeyIdValue && 
        (dk.file_index === fileIndex || (dk.file_index === 0 && fileIndex === 0))
      )
      console.log(`[MessageController] Looking for device key with file_index ${fileIndex}, found:`, deviceKeyData)
      
      if (!deviceKeyData) {
        throw new Error(`No device key found for file ${fileIndex}. Available keys: ${this.deviceKeysValue.map(dk => `device:${dk.device_key_id}, file:${dk.file_index}`).join(', ')}`)
      }

      const keys = await cryptoManager.getPrivateKey(this.currentDeviceKeyIdValue)
      console.log(`[MessageController] Got private keys for device: ${this.currentDeviceKeyIdValue}`)
      
      const aesKey = await cryptoManager.decryptAESKey(deviceKeyData.encrypted_aes_key, keys.encryptionKey)
      console.log(`[MessageController] Decrypted AES key`)
      
      // Decrypt the file
      const decryptedBlob = await cryptoManager.decryptFile(encryptedBlob, aesKey)
      console.log(`[MessageController] Decrypted file blob, size: ${decryptedBlob.size}`)
      
      // Create image preview
      const url = URL.createObjectURL(decryptedBlob)
      previewElement.innerHTML = `<img src="${url}" class="max-w-xs rounded" alt="${fileData.filename}" />`
      
      // Store the blob URL for cleanup
      this._blobUrls = this._blobUrls || []
      this._blobUrls.push(url)
      
      console.log(`[MessageController] Successfully decrypted and displayed image`)
    } catch (error) {
      console.error('Error decrypting image:', error)
      previewElement.innerHTML = `<div class="text-error text-sm">Failed to decrypt image: ${error.message}</div>`
    }
  }

  async downloadFile(fileIndex) {
    try {
      const fileData = this.filesDataValue[fileIndex]
      const response = await fetch(`/rails/active_storage/blobs/${fileData.id}`)
      const encryptedBlob = await response.blob()

      // Find the AES key for this specific file using file_index
      const deviceKeyData = this.deviceKeysValue.find(dk => 
        dk.device_key_id.toString() === this.currentDeviceKeyIdValue && 
        (dk.file_index === fileIndex || (dk.file_index === 0 && fileIndex === 0))
      )
      if (!deviceKeyData) {
        throw new Error(`No device key found for file ${fileIndex}`)
      }

      const keys = await cryptoManager.getPrivateKey(this.currentDeviceKeyIdValue)
      const aesKey = await cryptoManager.decryptAESKey(deviceKeyData.encrypted_aes_key, keys.encryptionKey)
      const decryptedBlob = await cryptoManager.decryptFile(encryptedBlob, aesKey)

      // Create download link
      const url = URL.createObjectURL(decryptedBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileData.filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error downloading file:', error)
      alert('Failed to download file: ' + error.message)
    }
  }

  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }
}

