class SessionsController < ApplicationController
  skip_before_action :authenticate, only: %i[ new create ]

  before_action :set_session, only: :destroy

  def index
    @sessions = Current.user.sessions.order(created_at: :desc)
  end

  def new
  end

  def create
    if user = User.authenticate_by(email: params[:email], password: params[:password])
      @session = user.sessions.create!
      cookies.signed.permanent[:session_token] = { value: @session.id, httponly: true }

      # Get or create device key for this device
      device_key = get_or_create_device_key(user)
      session[:device_key_id] = device_key.id if device_key

      redirect_to root_path, notice: t("authentication.sign_in_success")
    else
      redirect_to sign_in_path(email_hint: params[:email]), alert: t("authentication.invalid_credentials")
    end
  end

  def destroy
    @session.destroy; redirect_to(sessions_path, notice: t("sessions.session_logged_out"))
  end

  private
    def set_session
      @session = Current.user.sessions.find(params[:id])
    end

    def get_or_create_device_key(user)
      Rails.logger.debug "SessionsController: Checking for device key creation"
      Rails.logger.debug "SessionsController: public_encryption_key present: #{params[:public_encryption_key].present?}"
      Rails.logger.debug "SessionsController: public_signing_key present: #{params[:public_signing_key].present?}"
      
      # Check if there's a pending device key registration
      if params[:public_encryption_key].present? && params[:public_signing_key].present?
        Rails.logger.debug "SessionsController: Creating new device key for user #{user.id}"
        create_new_device_key(user)
      else
        Rails.logger.debug "SessionsController: No public keys provided"
        # Just mark existing device as used if we have one in session
        if session[:device_key_id].present?
          device_key = user.device_keys.find_by(id: session[:device_key_id])
          device_key&.mark_used!
          device_key
        else
          # User signed in on a new device without generating keys yet
          # They'll need to generate keys via the UI
          Rails.logger.debug "SessionsController: No device key found, returning nil"
          nil
        end
      end
    end

    def create_new_device_key(user)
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
end
