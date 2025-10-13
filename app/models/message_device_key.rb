class MessageDeviceKey < ApplicationRecord
  belongs_to :message
  belongs_to :device_key

  validates :encrypted_aes_key, presence: true
end
