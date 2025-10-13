import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  async connect() {
    console.log('=== KEY MIGRATION CONTROLLER ===')
    console.log('Connected at:', new Date().toISOString())
    
    // Check if we need to migrate keys from temp storage after registration
    const pendingEmail = sessionStorage.getItem('pendingKeyMigration')
    
    if (pendingEmail) {
      console.log('Found pending key migration for email:', pendingEmail)
      await this.migrateKeys(pendingEmail)
      // Only remove if migration was successful
      const userIdMeta = document.querySelector('meta[name="current-user-id"]')
      if (userIdMeta) {
        const userId = String(userIdMeta.content) // Ensure string
        const keys = await cryptoManager.getPrivateKey(userId)
        if (keys) {
          console.log('Migration verified, removing pendingKeyMigration flag')
          sessionStorage.removeItem('pendingKeyMigration')
        } else {
          console.error('Migration may have failed - keys still not found')
        }
      }
    } else {
      console.log('No pending key migration')
    }

    // Verify keys are available for current user
    const userIdMeta = document.querySelector('meta[name="current-user-id"]')
    if (userIdMeta) {
      const userId = String(userIdMeta.content) // Ensure string
      console.log('Checking for keys with user ID (string):', userId)
      const keys = await cryptoManager.getPrivateKey(userId)
      if (keys) {
        console.log('✓ Private keys FOUND for user:', userId)
      } else {
        console.error('✗ Private keys NOT FOUND for user:', userId)
        console.error('This is a problem - user will not be able to send messages')
        console.error('Recommendation: Sign out, clear browser data, and register again')
      }
    }
    console.log('=== END KEY MIGRATION CONTROLLER ===')
  }

  async migrateKeys(email) {
    try {
      console.log('=== STARTING KEY MIGRATION ===')
      
      // Get the user ID from the meta tag (set after successful login)
      const userIdMeta = document.querySelector('meta[name="current-user-id"]')
      if (!userIdMeta) {
        console.error('❌ No user ID meta tag found, cannot migrate keys')
        return false
      }

      const userId = String(userIdMeta.content) // ALWAYS use string
      const tempUserId = `temp_${email}`

      console.log('Migration details:')
      console.log('  From:', tempUserId)
      console.log('  To:', userId, '(type:', typeof userId, ')')

      // Get keys from temp storage
      console.log('Fetching keys from temp storage...')
      const keys = await cryptoManager.getPrivateKey(tempUserId)
      if (!keys) {
        console.error('❌ No keys found in temp storage for:', tempUserId)
        console.error('Keys may not have been generated during registration')
        return false
      }

      console.log('✓ Found keys in temp storage')

      // Store under actual user ID (as string)
      console.log('Storing keys under user ID:', userId)
      await cryptoManager.storePrivateKey(userId, keys.encryptionKey, keys.signingKey)

      console.log('✓ Keys stored successfully')

      // Verify the keys were stored
      const verifyKeys = await cryptoManager.getPrivateKey(userId)
      if (!verifyKeys) {
        console.error('❌ Verification failed - keys not found after storage!')
        return false
      }
      console.log('✓ Verification passed - keys can be retrieved')

      // Clean up temp storage
      console.log('Cleaning up temp storage...')
      await cryptoManager.initDB()
      const db = cryptoManager.db
      const transaction = db.transaction(['keys'], 'readwrite')
      const store = transaction.objectStore('keys')
      store.delete(tempUserId)

      console.log('✅ Keys migrated successfully!')
      console.log('  Temp ID deleted:', tempUserId)
      console.log('  Now stored under:', userId)
      console.log('=== KEY MIGRATION COMPLETE ===')
      return true
    } catch (error) {
      console.error('=== KEY MIGRATION FAILED ===')
      console.error('Error:', error)
      console.error('Stack:', error.stack)
      return false
    }
  }
}

