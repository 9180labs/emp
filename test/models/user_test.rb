require "test_helper"

class UserTest < ActiveSupport::TestCase
  test "has many sessions" do
    user = User.reflect_on_association(:sessions)
    assert_equal :has_many, user.macro
  end

  test "has many messages" do
    user = User.reflect_on_association(:messages)
    assert_equal :has_many, user.macro
  end

  test "validates presence of email" do
    user = User.new(username: "testuser", password: "SecurePassword123!")
    assert_not user.valid?
    assert_includes user.errors[:email], "can't be blank"
  end

  test "validates presence of username" do
    user = User.new(email: "user@example.com", password: "SecurePassword123!")
    assert_not user.valid?
    assert_includes user.errors[:username], "can't be blank"
  end


  test "validates uniqueness of email" do
    User.create!(email: "user@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.new(email: "USER@EXAMPLE.COM", username: "user2", password: "SecurePassword123!")
    
    assert_not user2.valid?
    assert_includes user2.errors[:email], "has already been taken"
  end

  test "validates uniqueness of username" do
    User.create!(email: "user1@example.com", username: "testuser", password: "SecurePassword123!")
    user2 = User.new(email: "user2@example.com", username: "TESTUSER", password: "SecurePassword123!")
    
    assert_not user2.valid?
    assert_includes user2.errors[:username], "has already been taken"
  end

  test "validates email format" do
    user = User.new(email: "invalid_email", username: "testuser", password: "SecurePassword123!")
    assert_not user.valid?
    assert_includes user.errors[:email], "is invalid"
  end

  test "validates password length" do
    user = User.new(email: "user@example.com", username: "testuser", password: "short")
    assert_not user.valid?
    assert_includes user.errors[:password], "is too short (minimum is 12 characters)"
  end

  test "normalizes email to lowercase" do
    user = User.new(email: "USER@EXAMPLE.COM", username: "testuser", password: "SecurePassword123!")
    user.valid?
    assert_equal "user@example.com", user.email
  end

  test "normalizes username to lowercase" do
    user = User.new(email: "user@example.com", username: "TestUser", password: "SecurePassword123!")
    user.valid?
    assert_equal "testuser", user.username
  end

  test "conversations returns all conversations for user" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    user3 = User.create!(email: "user3@example.com", username: "user3", password: "SecurePassword123!")
    
    conv1 = Conversation.create!(user1: user1, user2: user2)
    conv2 = Conversation.create!(user1: user3, user2: user1)
    
    assert_includes user1.conversations, conv1
    assert_includes user1.conversations, conv2
    assert_equal 2, user1.conversations.count
  end

  test "conversation_with finds existing conversation" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    
    conversation = Conversation.create!(user1: user1, user2: user2)
    
    assert_equal conversation, user1.conversation_with(user2)
    assert_equal conversation, user2.conversation_with(user1)
  end

  test "conversation_with returns nil if no conversation exists" do
    user1 = User.create!(email: "user1@example.com", username: "user1", password: "SecurePassword123!")
    user2 = User.create!(email: "user2@example.com", username: "user2", password: "SecurePassword123!")
    
    assert_nil user1.conversation_with(user2)
  end
end
