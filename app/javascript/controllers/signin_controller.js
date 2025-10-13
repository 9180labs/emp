import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  async connect() {
    // Check if we need to migrate keys from temp storage after registration
    const pendingEmail = sessionStorage.getItem('pendingKeyMigration')
    
    if (pendingEmail) {
      await this.migrateKeys(pendingEmail)
      sessionStorage.removeItem('pendingKeyMigration')
    }
  }

  async migrateKeys(email) {
    try {
      // Get the user ID from the meta tag (set after successful login)
      const userIdMeta = document.querySelector('meta[name="current-user-id"]')
      if (!userIdMeta) return

      const userId = userIdMeta.content
      const tempUserId = `temp_${email}`

      // Get keys from temp storage
      const keys = await cryptoManager.getPrivateKey(tempUserId)
      if (!keys) return

      // Store under actual user ID
      await cryptoManager.storePrivateKey(userId, keys.encryptionKey, keys.signingKey)

      // Clean up temp storage
      await cryptoManager.initDB()
      const db = cryptoManager.db
      const transaction = db.transaction(['keys'], 'readwrite')
      const store = transaction.objectStore('keys')
      store.delete(tempUserId)

      console.log('Keys migrated successfully')
    } catch (error) {
      console.error('Error migrating keys:', error)
    }
  }
}

