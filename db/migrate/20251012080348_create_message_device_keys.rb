class CreateMessageDeviceKeys < ActiveRecord::Migration[8.1]
  def change
    create_table :message_device_keys do |t|
      t.references :message, null: false, foreign_key: true
      t.references :device_key, null: false, foreign_key: true
      t.text :encrypted_aes_key, null: false

      t.timestamps
    end
    
    add_index :message_device_keys, [:message_id, :device_key_id], unique: true
  end
end
