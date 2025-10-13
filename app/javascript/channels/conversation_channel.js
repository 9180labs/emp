import consumer from "./consumer"

// This will be dynamically subscribed from the conversation controller
// when a user opens a conversation
export function subscribeToConversation(conversationId, callbacks) {
  return consumer.subscriptions.create(
    { channel: "ConversationChannel", id: conversationId },
    {
      connected() {
        console.log(`Connected to conversation ${conversationId}`)
        if (callbacks.connected) callbacks.connected()
      },

      disconnected() {
        console.log(`Disconnected from conversation ${conversationId}`)
        if (callbacks.disconnected) callbacks.disconnected()
      },

      received(data) {
        console.log("Received message via Action Cable")
        // Turbo will automatically process the stream if data is HTML
        if (callbacks.received) callbacks.received(data)
      }
    }
  )
}
