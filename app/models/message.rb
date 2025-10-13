class Message < ApplicationRecord
  belongs_to :conversation
  belongs_to :user
  has_one_attached :encrypted_file
  has_many :message_device_keys, dependent: :destroy
  has_many :device_keys, through: :message_device_keys

  validates :encrypted_content, presence: true, unless: :encrypted_file_attached?
  validates :signature, presence: true

  scope :in_conversation, ->(conversation) { where(conversation: conversation).order(created_at: :asc) }
  scope :recent, -> { order(created_at: :desc) }

  after_create_commit :update_conversation_timestamp
  after_create_commit :broadcast_message, unless: -> { Rails.env.test? }

  private

  def encrypted_file_attached?
    encrypted_file.attached?
  end

  def update_conversation_timestamp
    conversation.update(last_message_at: created_at)
  end

  def broadcast_message
    # Get the current user ID for proper message positioning
    current_user_id = Current.user&.id
    
    Rails.logger.debug "Broadcasting message #{id} to conversation #{conversation.id}"
    Rails.logger.debug "Current user ID: #{current_user_id}"
    Rails.logger.debug "Message user ID: #{user_id}"
    
    broadcast_append_to(
      conversation,
      target: "messages",
      partial: "messages/message",
      locals: { message: self, current_user_id: current_user_id }
    )
    
    Rails.logger.debug "Broadcast completed for message #{id}"
  end
end
