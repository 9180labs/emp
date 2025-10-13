class ConversationsController < ApplicationController
  before_action :set_conversation, only: [:show]

  def index
    @conversations = Current.user.conversations.recent.includes(:user1, :user2)
    @users = User.where.not(id: Current.user.id).order(:username)
  end

  def show
    @messages = @conversation.messages.in_conversation(@conversation)
    @other_user = @conversation.other_user(Current.user)
  end

  def create
    other_user = User.find(params[:user_id])
    
    # Check if conversation already exists
    @conversation = Current.user.conversation_with(other_user)
    
    if @conversation
      redirect_to @conversation
    else
      # Create new conversation
      @conversation = Conversation.new(user1: Current.user, user2: other_user)
      
      if @conversation.save
        redirect_to @conversation
      else
        redirect_to conversations_path, alert: "Could not create conversation"
      end
    end
  end

  private

  def set_conversation
    @conversation = Conversation.find(params[:id])
    
    unless @conversation.includes_user?(Current.user)
      redirect_to conversations_path, alert: "You don't have access to this conversation"
    end
  end
end
