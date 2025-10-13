class Conversation < ApplicationRecord
  belongs_to :user1, class_name: "User"
  belongs_to :user2, class_name: "User"
  has_many :messages, dependent: :destroy

  validates :user1_id, presence: true
  validates :user2_id, presence: true
  validate :users_must_be_different

  scope :for_user, ->(user) { where("user1_id = ? OR user2_id = ?", user.id, user.id) }
  scope :recent, -> { order(last_message_at: :desc, updated_at: :desc) }

  def other_user(current_user)
    current_user.id == user1_id ? user2 : user1
  end

  def includes_user?(user)
    user1_id == user.id || user2_id == user.id
  end

  private

  def users_must_be_different
    if user1_id == user2_id
      errors.add(:base, "Cannot create conversation with yourself")
    end
  end
end
