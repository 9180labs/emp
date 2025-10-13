class AddEncryptedKeySenderToMessages < ActiveRecord::Migration[8.1]
  def change
    add_column :messages, :encrypted_key_sender, :text
  end
end
