class AddFileIndexToMessageDeviceKeys < ActiveRecord::Migration[8.1]
  def change
    add_column :message_device_keys, :file_index, :integer
  end
end
