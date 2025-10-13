require "test_helper"

class MessageTest < ActiveSupport::TestCase
  test "belongs to conversation" do
    message = Message.reflect_on_association(:conversation)
    assert_equal :belongs_to, message.macro
  end

  test "belongs to user" do
    message = Message.reflect_on_association(:user)
    assert_equal :belongs_to, message.macro
  end

  test "validates encrypted_content presence unless file is attached" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    message = Message.new(
      conversation: conversation,
      user: user1,
      signature: "signature"
    )
    
    assert_not message.valid?
    assert_includes message.errors[:encrypted_content], "can't be blank"
  end

  test "in_conversation scope returns messages for a conversation ordered by created_at" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    message1 = Message.create!(
      conversation: conversation,
      user: user1,
      encrypted_content: "content1",
      signature: "sig1"
    )
    
    message2 = Message.create!(
      conversation: conversation,
      user: user2,
      encrypted_content: "content2",
      signature: "sig2"
    )
    
    messages = Message.in_conversation(conversation)
    assert_equal [message1, message2], messages.to_a
  end

  test "recent scope returns messages ordered by created_at descending" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    message1 = Message.create!(
      conversation: conversation,
      user: user1,
      encrypted_content: "content1",
      signature: "sig1",
      created_at: 2.hours.ago
    )
    
    message2 = Message.create!(
      conversation: conversation,
      user: user2,
      encrypted_content: "content2",
      signature: "sig2",
      created_at: 1.hour.ago
    )
    
    messages = Message.recent
    assert_equal [message2, message1], messages.to_a
  end

  test "updates conversation last_message_at after create" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    assert_nil conversation.last_message_at
    
    message = Message.create!(
      conversation: conversation,
      user: user1,
      encrypted_content: "content",
      signature: "sig"
    )
    
    conversation.reload
    assert_not_nil conversation.last_message_at
    assert_in_delta message.created_at.to_i, conversation.last_message_at.to_i, 1
  end
end
