class CreateMessages < ActiveRecord::Migration[8.1]
  def change
    create_table :messages do |t|
      t.references :conversation, null: false, foreign_key: true
      t.references :user, null: false, foreign_key: true
      t.text :encrypted_content
      t.text :encrypted_key
      t.text :signature

      t.timestamps
    end
  end
end
