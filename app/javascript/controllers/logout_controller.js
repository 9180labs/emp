import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  async clearKeys(event) {
    try {
      // Get device key ID
      const deviceKeyIdMeta = document.querySelector('meta[name="device-key-id"]')
      if (!deviceKeyIdMeta) {
        console.log('No device key ID found, skipping key cleanup')
        return
      }

      const deviceKeyId = String(deviceKeyIdMeta.content)
      console.log('Clearing encryption keys for device:', deviceKeyId)

      // Initialize DB if needed
      await cryptoManager.initDB()
      const db = cryptoManager.db

      // Delete the device's keys from IndexedDB
      const transaction = db.transaction(['keys'], 'readwrite')
      const store = transaction.objectStore(['keys'])
      
      await new Promise((resolve, reject) => {
        const request = store.delete(deviceKeyId)
        request.onsuccess = () => {
          console.log('✓ Encryption keys cleared for device:', deviceKeyId)
          resolve()
        }
        request.onerror = () => {
          console.error('Error clearing keys:', request.error)
          reject(request.error)
        }
      })

      // Clear any pending migration
      sessionStorage.removeItem('pendingKeyMigration')
      
      console.log('✓ Key cleanup complete')
    } catch (error) {
      console.error('Error during key cleanup:', error)
      // Don't prevent logout even if key cleanup fails
    } finally {
      // Allow the link to proceed with logout
      // Don't prevent default - let the link work normally
    }
  }
}

