import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  static targets = ["decryptedContent", "verificationStatus"]
  
  static values = {
    encryptedContent: String,
    deviceKeys: Array,
    signature: String,
    senderId: String,
    senderDeviceKeys: Array,
    currentUserId: String,
    currentDeviceKeyId: String,
    isFromCurrentUser: Boolean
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

      // Get ALL stored keys from IndexedDB to try
      const allStoredKeys = await cryptoManager.getAllStoredKeys()
      const storedKeyIds = allStoredKeys.map(key => key.id).filter(Boolean)

      // Combine and deduplicate
      const deviceKeyIds = [...new Set([...possibleDeviceKeyIds, ...messageDeviceKeyIds, ...storedKeyIds])]

      console.log('[MessageController] Trying device key IDs:', deviceKeyIds)
      console.log('[MessageController] All stored key IDs:', storedKeyIds)
      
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
          
          // Decrypt the message content
          decryptedMessage = await cryptoManager.decryptMessage(this.encryptedContentValue, aesKey)
          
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
        this.decryptedContentTarget.innerHTML = '<span class="text-error">⚠️ Decryption failed</span>'
        this.verificationStatusTarget.innerHTML = '<span class="text-error">Decryption failed</span>'
        return
      }
      
      // Determine message positioning based on sender
      const isFromCurrentUser = this.determineMessageOwnership()
      console.log('[MessageController] Message ownership - isFromCurrentUser:', isFromCurrentUser)
      
      // Update the message positioning
      this.updateMessagePosition(isFromCurrentUser)
      
      // Display decrypted message
      console.log('[MessageController] Displaying decrypted message:', decryptedMessage)
      this.decryptedContentTarget.textContent = decryptedMessage
      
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
      console.log('[MessageController] Starting signature verification')
      console.log('[MessageController] Sender device keys:', this.senderDeviceKeysValue)
      console.log('[MessageController] Signature:', this.signatureValue)
      console.log('[MessageController] Encrypted content:', this.encryptedContentValue)
      
      // Use the first device key's signing key (they should all be from the same user)
      if (!this.senderDeviceKeysValue || this.senderDeviceKeysValue.length === 0) {
        console.log('[MessageController] No sender device keys found')
        this.verificationStatusTarget.innerHTML = '<span class="text-warning">No signature key</span>'
        return
      }

      // Try all sender device keys until one works
      let isValid = false
      let successfulDeviceKey = null
      
      for (const senderDeviceKey of this.senderDeviceKeysValue) {
        console.log('[MessageController] Trying sender device key:', senderDeviceKey.id)
        console.log('[MessageController] Sender signing key (first 100 chars):', senderDeviceKey.signing.substring(0, 100))
        
        try {
          const senderSigningKey = await cryptoManager.importPublicKey(senderDeviceKey.signing, 'RSA-PSS')
          console.log('[MessageController] Imported sender signing key successfully')
          
          // Verify signature using the encrypted content (not decrypted)
          isValid = await cryptoManager.verifySignature(
            this.encryptedContentValue,
            this.signatureValue,
            senderSigningKey
          )
          
          console.log('[MessageController] Signature verification result with device key', senderDeviceKey.id, ':', isValid)
          
          if (isValid) {
            successfulDeviceKey = senderDeviceKey
            break
          }
        } catch (error) {
          console.log('[MessageController] Error verifying with device key', senderDeviceKey.id, ':', error)
          continue
        }
      }
      
      console.log('[MessageController] Final signature verification result:', isValid)
      console.log('[MessageController] Successful device key:', successfulDeviceKey)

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
}

