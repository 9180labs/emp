class MessagesController < ApplicationController
  before_action :set_conversation

  def create
    @message = @conversation.messages.build(message_params.except(:device_keys))
    @message.user = Current.user

    # Create MessageDeviceKey records for each device BEFORE saving
    device_keys_data = JSON.parse(params[:message][:device_keys])
    device_keys_data.each do |device_key_data|
      @message.message_device_keys.build(
        device_key_id: device_key_data['device_key_id'],
        encrypted_aes_key: device_key_data['encrypted_aes_key'],
        file_index: device_key_data['file_index']
      )
    end

    if @message.save
      head :ok
    else
      Rails.logger.error "Message save failed: #{@message.errors.full_messages}"
      render json: { errors: @message.errors.full_messages }, status: :unprocessable_entity
    end
  rescue JSON::ParserError => e
    Rails.logger.error "JSON parse error: #{e.message}"
    render json: { errors: ["Invalid device keys format"] }, status: :unprocessable_entity
  rescue => e
    Rails.logger.error "Unexpected error: #{e.message}"
    render json: { errors: ["Unexpected error occurred"] }, status: :internal_server_error
  end

  private

  def set_conversation
    @conversation = Conversation.find(params[:conversation_id])
    
    unless @conversation.includes_user?(Current.user)
      head :forbidden
    end
  end

  def message_params
    params.require(:message).permit(:encrypted_content, :signature, :device_keys, encrypted_files: [])
  end
end
