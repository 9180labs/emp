class Message < ApplicationRecord
  belongs_to :conversation
  belongs_to :user
  has_many_attached :encrypted_files
  has_many :message_device_keys, dependent: :destroy
  has_many :device_keys, through: :message_device_keys

  validates :encrypted_content, presence: true, unless: -> { encrypted_files.attached? }
  validates :signature, presence: true
  validates :encrypted_files, size: { less_than: 100.megabytes }

  scope :in_conversation, ->(conversation) { where(conversation: conversation).order(created_at: :asc) }
  scope :recent, -> { order(created_at: :desc) }

  after_create_commit :update_conversation_timestamp
  after_create_commit :broadcast_message, unless: -> { Rails.env.test? }

  private

  def encrypted_files_attached?
    encrypted_files.attached?
  end

  def update_conversation_timestamp
    conversation.update(last_message_at: created_at)
  end

  def broadcast_message
    # Get the current user ID for proper message positioning
    current_user_id = Current.user&.id
    
    broadcast_append_to(
      conversation,
      target: "messages",
      partial: "messages/message",
      locals: { message: self, current_user_id: current_user_id }
    )
  end
end
