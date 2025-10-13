class DeviceKey < ApplicationRecord
  belongs_to :user
  has_many :message_device_keys, dependent: :destroy
  has_many :messages, through: :message_device_keys

  validates :public_encryption_key, presence: true
  validates :public_signing_key, presence: true

  scope :active, -> { where("last_used_at > ?", 30.days.ago) }
  scope :for_user, ->(user) { where(user: user).order(last_used_at: :desc) }

  def mark_used!
    update(last_used_at: Time.current)
  end

  def display_name
    device_name.presence || "Unknown Device"
  end
end
