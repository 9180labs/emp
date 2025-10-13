require "test_helper"

class ConversationTest < ActiveSupport::TestCase
  test "belongs to user1" do
    conversation = Conversation.reflect_on_association(:user1)
    assert_equal :belongs_to, conversation.macro
  end

  test "belongs to user2" do
    conversation = Conversation.reflect_on_association(:user2)
    assert_equal :belongs_to, conversation.macro
  end

  test "has many messages" do
    conversation = Conversation.reflect_on_association(:messages)
    assert_equal :has_many, conversation.macro
  end

  test "validates users must be different" do
    user = User.create!(email: "user@example.com", username: "testuser", password: "SecurePassword123!")
    
    conversation = Conversation.new(user1: user, user2: user)
    assert_not conversation.valid?
    assert_includes conversation.errors[:base], "Cannot create conversation with yourself"
  end

  test "for_user scope returns conversations for a given user" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    user3 = User.create!(email: "user3@example.com", username: "user3", password: "SecurePassword123!")
    
    conv1 = Conversation.create!(user1: user1, user2: user2)
    conv2 = Conversation.create!(user1: user3, user2: user1)
    conv3 = Conversation.create!(user1: user2, user2: user3)
    
    user1_conversations = Conversation.for_user(user1)
    
    assert_includes user1_conversations, conv1
    assert_includes user1_conversations, conv2
    assert_not_includes user1_conversations, conv3
  end

  test "recent scope orders by last_message_at descending" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    user3 = User.create!(email: "user3@example.com", username: "user3", password: "SecurePassword123!")
    
    conv1 = Conversation.create!(user1: user1, user2: user2, last_message_at: 3.days.ago)
    conv2 = Conversation.create!(user1: user1, user2: user3, last_message_at: 1.day.ago)
    
    conversations = Conversation.recent
    
    assert_equal [conv2, conv1], conversations.to_a
  end

  test "other_user returns the other participant" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    assert_equal user2, conversation.other_user(user1)
    assert_equal user1, conversation.other_user(user2)
  end

  test "includes_user? returns true if user is a participant" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    user3 = User.create!(email: "user3@example.com", username: "user3", password: "SecurePassword123!")
    
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    assert conversation.includes_user?(user1)
    assert conversation.includes_user?(user2)
    assert_not conversation.includes_user?(user3)
  end
end
