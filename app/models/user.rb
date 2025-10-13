class User < ApplicationRecord
  has_secure_password

  generates_token_for :email_verification, expires_in: 2.days do
    email
  end

  generates_token_for :password_reset, expires_in: 20.minutes do
    password_salt.last(10)
  end


  has_many :sessions, dependent: :destroy
  has_many :messages, dependent: :destroy
  has_many :conversations_as_user1, class_name: "Conversation", foreign_key: "user1_id", dependent: :destroy
  has_many :conversations_as_user2, class_name: "Conversation", foreign_key: "user2_id", dependent: :destroy
  has_many :device_keys, dependent: :destroy

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :username, presence: true, uniqueness: true, length: { minimum: 3, maximum: 30 }
  validates :password, allow_nil: true, length: { minimum: 12 }

  normalizes :username, with: -> { _1.strip.downcase }

  normalizes :email, with: -> { _1.strip.downcase }

  before_validation if: :email_changed?, on: :update do
    self.verified = false
  end

  after_update if: :password_digest_previously_changed? do
    sessions.where.not(id: Current.session).delete_all
  end

  def conversations
    Conversation.where("user1_id = ? OR user2_id = ?", id, id)
  end

  def conversation_with(other_user)
    conversations.find_by(
      "(user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)",
      id, other_user.id, other_user.id, id
    )
  end

  def all_public_keys
    device_keys.pluck(:id, :public_encryption_key, :public_signing_key).map do |id, enc_key, sig_key|
      {
        id: id,
        encryption: enc_key,
        signing: sig_key
      }
    end
  end
end
