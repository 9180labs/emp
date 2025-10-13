class CreateDeviceKeys < ActiveRecord::Migration[8.1]
  def change
    create_table :device_keys do |t|
      t.references :user, null: false, foreign_key: true
      t.text :public_encryption_key, null: false
      t.text :public_signing_key, null: false
      t.string :device_name
      t.datetime :last_used_at

      t.timestamps
    end
    
    add_index :device_keys, [:user_id, :device_name], unique: true, where: "device_name IS NOT NULL"
  end
end
