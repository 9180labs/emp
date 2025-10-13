class CreateConversations < ActiveRecord::Migration[8.1]
  def change
    create_table :conversations do |t|
      t.integer :user1_id
      t.integer :user2_id
      t.datetime :last_message_at

      t.timestamps
    end
    add_index :conversations, :user1_id
    add_index :conversations, :user2_id
  end
end
