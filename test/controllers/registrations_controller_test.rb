require "test_helper"

class RegistrationsControllerTest < ActionDispatch::IntegrationTest
  test "should get new" do
    get sign_up_url
    assert_response :success
  end

  test "should sign up" do
    assert_difference("User.count") do
      post sign_up_url, params: { 
        email: "lazaronixon@hey.com", 
        username: "lazaronixon",
        password: "Secret1*3*5*", 
        password_confirmation: "Secret1*3*5*",
        public_encryption_key: "test_encryption_key",
        public_signing_key: "test_signing_key"
      }
    end

    assert_redirected_to root_url
  end
end
