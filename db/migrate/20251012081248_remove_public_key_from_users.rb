class RemovePublicKeyFromUsers < ActiveRecord::Migration[8.1]
  def change
    remove_column :users, :public_key, :text
  end
end
