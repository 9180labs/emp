# EMP - End-to-End Encrypted Messaging Platform

A modern Rails 8 application providing true end-to-end encrypted messaging with real-time capabilities.

## Features

- **End-to-End Encryption (E2EE)**: Messages are encrypted on the client-side before being sent to the server
- **Hybrid Encryption**: Combines RSA-OAEP (4096-bit) and AES-256-GCM for secure and efficient encryption
- **Digital Signatures**: RSA-PSS signatures ensure message authenticity and non-repudiation
- **Real-Time Messaging**: WebSocket-based chat using Action Cable with Solid Cable
- **Multi-Device Support**: Each device has unique encryption keys for secure cross-device messaging
- **Message Positioning**: Automatic left/right alignment based on sender
- **Internationalization**: Full localization support (currently English)
- **Modern UI**: Beautiful, responsive interface built with Tailwind CSS v4 and DaisyUI 5
- **Zero-Knowledge Architecture**: Server never has access to unencrypted content or private keys

## Technology Stack

- **Backend**: Rails 8.1 (Beta)
- **Database**: PostgreSQL
- **Frontend**: Hotwire (Turbo + Stimulus)
- **Styling**: Tailwind CSS v4 + DaisyUI 5
- **JavaScript Runtime**: Bun
- **Real-time**: Action Cable with Solid_cable
- **Background Jobs**: Solid_queue
- **Caching**: Solid_cache
- **Authentication**: authentication-zero gem
- **Testing**: Minitest with Shoulda Matchers
- **Localization**: Rails I18n (English)

## Security Architecture

### Client-Side Encryption

1. **Key Generation**: During registration, two RSA key pairs (4096-bit) are generated:
   - **Encryption Key Pair**: RSA-OAEP for encrypting/decrypting messages
   - **Signing Key Pair**: RSA-PSS for signing/verifying messages

2. **Key Storage**:
   - **Private Keys**: Stored securely in browser's IndexedDB (never sent to server)
   - **Public Keys**: Stored on server for key exchange

3. **Message Encryption Flow**:
   ```
   1. Generate random AES-256-GCM key
   2. Encrypt message content with AES key
   3. Encrypt AES key with recipient's RSA public key
   4. Sign encrypted message with sender's RSA private key
   5. Send encrypted content + encrypted key + signature to server
   ```

4. **Message Decryption Flow**:
   ```
   1. Retrieve private RSA key from IndexedDB
   2. Decrypt AES key using private RSA key
   3. Decrypt message content using AES key
   4. Verify signature using sender's public key
   ```

### What the Server Knows

- User email, username, and public keys
- Encrypted message content (unreadable)
- Encrypted AES keys (unreadable)
- Message metadata (timestamps, sender, recipient)
- Encrypted file blobs (unreadable)

### What the Server Does NOT Know

- Private encryption or signing keys
- Decrypted message content
- Decrypted files
- AES symmetric keys

## Installation

### Prerequisites

- Ruby 3.4.6
- PostgreSQL
- Bun (JavaScript runtime)

### Setup

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd emp
   ```

2. Install dependencies:
   ```bash
   bundle install
   bun install
   ```

3. Configure database:
   ```bash
   # Update config/database.yml with your PostgreSQL credentials
   rails db:create
   rails db:migrate
   ```

4. Start the development server:
   ```bash
   bin/dev
   ```

5. Visit `http://localhost:3000` and create an account

## Usage

### Creating an Account

1. Click "Sign up"
2. Enter username, email, and password (minimum 12 characters)
3. Your encryption keys are generated automatically in your browser
4. Keep your browser data safe - losing it means losing access to messages

### Starting a Conversation

1. Click "Find Users" from the navigation
2. Select a user to message
3. Start sending encrypted messages!

### Sending Messages

1. Type your message in the input field
2. Press Enter or click Send
3. Message is encrypted and sent to all conversation participants
4. Real-time delivery via WebSocket

### Key Management

⚠️ **Important**: Your private keys are stored only in your browser's IndexedDB. If you:
- Clear browser data
- Use a different browser/device
- Lose access to your browser

You will **permanently lose access** to decrypt your messages. Consider implementing a key backup mechanism for production use.

## Recent Improvements

### User Experience Enhancements
- **Message positioning**: Automatic left/right alignment based on sender
- **Real-time updates**: Streamed messages maintain proper positioning
- **Sidebar improvements**: Footer with copyright and branding
- **Localization**: Full English localization with Rails I18n
- **Responsive design**: Optimized for desktop and mobile

### Security Improvements
- **Robust decryption**: Tries multiple device keys for reliable message decryption
- **Error handling**: Better error messages and fallback mechanisms
- **Key management**: Improved device key handling across sessions

## Testing

Run the full test suite:
```bash
rails test
```

Run specific test files:
```bash
rails test test/models/user_test.rb
rails test test/models/conversation_test.rb
rails test test/models/message_test.rb
```

## Project Structure

```
app/
├── channels/          # Action Cable channels for real-time messaging
├── controllers/       # Rails controllers
├── javascript/
│   ├── controllers/   # Stimulus controllers
│   ├── channels/      # Action Cable client
│   └── crypto.js      # Web Crypto API wrapper
├── models/            # ActiveRecord models
└── views/             # ERB templates

test/
├── models/            # Model tests
├── controllers/       # Controller tests
└── system/            # System/integration tests
```

## Security Considerations

### For Development

- Keys are generated using Web Crypto API (cryptographically secure)
- All cryptographic operations use browser's built-in crypto
- HTTPS is required in production

### For Production Deployment

Consider implementing:

1. **Key Backup/Recovery**: Encrypted backup of private keys
2. **Device Management**: Multi-device support with key synchronization
3. **Forward Secrecy**: Rotate keys periodically
4. **Perfect Forward Secrecy**: Implement Double Ratchet algorithm
5. **Rate Limiting**: Prevent brute force attacks
6. **Audit Logging**: Track security-relevant events
7. **Content Security Policy**: Strict CSP headers
8. **HTTPS Only**: Force HTTPS for all connections

## Limitations

- **No Message History on New Devices**: Keys are device-specific
- **No Account Recovery**: If you lose your keys, messages are unrecoverable
- **No Group Encryption**: Currently supports only one-on-one conversations
- **Browser Dependency**: Requires modern browser with Web Crypto API support

## Contributing

1. Fork the repository
2. Create a feature branch
3. Write tests for new features
4. Ensure all tests pass
5. Submit a pull request

## License

This project is available for use under the MIT License.

## Support

For issues, questions, or contributions, please open an issue on GitHub.

---

**Note**: This application provides strong encryption, but security is a complex topic. For production use with sensitive data, consider a professional security audit.
