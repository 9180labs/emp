class DevicesController < ApplicationController
  def index
    @devices = Current.user.device_keys.order(last_used_at: :desc)
  end

  def show
    @device = Current.user.device_keys.find(params[:id])
  end

  def destroy
    @device = Current.user.device_keys.find(params[:id])
    
    # Don't allow deleting the current device
    if @device.id.to_s == session[:device_key_id]
      redirect_to devices_path, alert: "Cannot delete your current device"
      return
    end
    
    @device.destroy
    redirect_to devices_path, notice: "Device removed successfully"
  end
end
