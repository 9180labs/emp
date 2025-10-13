import { Controller } from "@hotwired/stimulus"
import { cryptoManager } from "../crypto"

export default class extends Controller {
  async connect() {
    console.log('=== KEY DEBUG CONTROLLER ===')
    await this.debugKeys()
  }

  async debugKeys() {
    try {
      await cryptoManager.initDB()
      const db = cryptoManager.db
      
      // Get all keys from IndexedDB
      const transaction = db.transaction(['keys'], 'readonly')
      const store = transaction.objectStore('keys')
      const request = store.getAllKeys()
      
      request.onsuccess = async () => {
        const allKeys = request.result
        console.log('=== ALL KEYS IN INDEXEDDB ===')
        console.log('Total keys stored:', allKeys.length)
        console.log('Key IDs:', allKeys)
        
        // Get current user ID
        const userIdMeta = document.querySelector('meta[name="current-user-id"]')
        if (userIdMeta) {
          const userId = userIdMeta.content
          console.log('Current user ID from meta tag:', userId)
          
          // Check if this user has keys
          const hasKeys = allKeys.includes(userId) || allKeys.includes(parseInt(userId))
          console.log('Keys exist for current user?', hasKeys)
        } else {
          console.log('No user ID meta tag found')
        }
        
        // Check sessionStorage
        const pendingMigration = sessionStorage.getItem('pendingKeyMigration')
        console.log('Pending migration email:', pendingMigration)
        
        console.log('=== END KEY DEBUG ===')
      }
      
      request.onerror = () => {
        console.error('Error reading keys from IndexedDB:', request.error)
      }
    } catch (error) {
      console.error('Error in key debug:', error)
    }
  }

  // Manual actions you can call from console
  async listAllKeys() {
    await cryptoManager.initDB()
    const db = cryptoManager.db
    const transaction = db.transaction(['keys'], 'readonly')
    const store = transaction.objectStore('keys')
    
    return new Promise((resolve) => {
      const request = store.getAllKeys()
      request.onsuccess = () => {
        console.log('All key IDs:', request.result)
        resolve(request.result)
      }
    })
  }

  async clearAllKeys() {
    if (!confirm('Are you sure you want to clear ALL encryption keys? This cannot be undone!')) {
      return
    }
    
    await cryptoManager.initDB()
    const db = cryptoManager.db
    const transaction = db.transaction(['keys'], 'readwrite')
    const store = transaction.objectStore('keys')
    
    return new Promise((resolve) => {
      const request = store.clear()
      request.onsuccess = () => {
        console.log('All keys cleared from IndexedDB')
        alert('All keys cleared. You will need to register a new account.')
        resolve()
      }
    })
  }
}

// Export for console access
if (typeof window !== 'undefined') {
  window.keyDebug = {
    async listKeys() {
      await cryptoManager.initDB()
      const db = cryptoManager.db
      const transaction = db.transaction(['keys'], 'readonly')
      const store = transaction.objectStore('keys')
      
      return new Promise((resolve) => {
        const request = store.getAllKeys()
        request.onsuccess = () => {
          console.log('All key IDs in IndexedDB:', request.result)
          resolve(request.result)
        }
      })
    },
    
    async getKey(userId) {
      const keys = await cryptoManager.getPrivateKey(userId.toString())
      console.log('Keys for user', userId, ':', keys ? 'FOUND' : 'NOT FOUND')
      return keys
    },
    
    async clearAll() {
      if (!confirm('Clear ALL keys? This cannot be undone!')) return
      await cryptoManager.initDB()
      const db = cryptoManager.db
      const transaction = db.transaction(['keys'], 'readwrite')
      const store = transaction.objectStore('keys')
      const request = store.clear()
      request.onsuccess = () => {
        console.log('✓ All keys cleared')
        alert('Keys cleared. Please register again.')
      }
    }
  }
  console.log('Key debug tools available: window.keyDebug.listKeys(), window.keyDebug.getKey(userId), window.keyDebug.clearAll()')
}

