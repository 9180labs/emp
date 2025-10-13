class UsersController < ApplicationController
  def index
    @users = User.where.not(id: Current.user.id).order(:username)
  end

  def show
    @user = User.find(params[:id])
  end
end
