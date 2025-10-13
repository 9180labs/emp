class RegistrationsController < ApplicationController
  skip_before_action :authenticate

  def new
    @user = User.new
  end

  def create
    @user = User.new(user_params.except(:public_encryption_key, :public_signing_key))

      if @user.save
        session_record = @user.sessions.create!
        cookies.signed.permanent[:session_token] = { value: session_record.id, httponly: true }

        # Create device key for this device
        device_key = create_device_key_for_user(@user)
        session[:device_key_id] = device_key.id

        send_email_verification
        # Force full page reload to ensure key migration runs
        redirect_to root_path, notice: "Welcome! You have signed up successfully", turbo: false
      else
        render :new, status: :unprocessable_entity
      end
  end

  private
    def user_params
      params.permit(:email, :username, :password, :password_confirmation, :public_encryption_key, :public_signing_key)
    end

    def create_device_key_for_user(user)
      device_name = detect_device_name
      user.device_keys.create!(
        public_encryption_key: params[:public_encryption_key],
        public_signing_key: params[:public_signing_key],
        device_name: device_name,
        last_used_at: Time.current
      )
    end

    def detect_device_name
      return "Unknown Device" if request.user_agent.blank?
      
      agent = request.user_agent
      browser = detect_browser(agent)
      os = detect_os(agent)
      
      "#{browser} on #{os}"
    end

    def detect_browser(agent)
      return "Firefox" if agent.include?("Firefox")
      return "Chrome" if agent.include?("Chrome")
      return "Safari" if agent.include?("Safari")
      return "Edge" if agent.include?("Edg")
      "Unknown Browser"
    end

    def detect_os(agent)
      return "Windows" if agent.include?("Windows")
      return "Mac" if agent.include?("Mac")
      return "Linux" if agent.include?("Linux")
      return "Android" if agent.include?("Android")
      return "iOS" if agent.include?("iPhone") || agent.include?("iPad")
      "Unknown OS"
    end

    def send_email_verification
      UserMailer.with(user: @user).email_verification.deliver_later
    end
end
