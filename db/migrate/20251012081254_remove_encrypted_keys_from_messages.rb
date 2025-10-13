class RemoveEncryptedKeysFromMessages < ActiveRecord::Migration[8.1]
  def change
    remove_column :messages, :encrypted_key, :text
    remove_column :messages, :encrypted_key_sender, :text
  end
end
