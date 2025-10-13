# This file should ensure the existence of records required to run the application in every environment (production,
# development, test). The code here should be idempotent so that it can be executed at any point in every environment.
# The data can then be loaded with the bin/rails db:seed command (or created alongside the database with db:setup).

# Create seed users for development/testing
# Note: These users won't have device keys, so they can't send/receive encrypted messages
# Device keys are only created through the registration process

User.find_or_create_by!(email: "alice@example.com") do |user|
  user.username = "alice"
  user.password = "passpasspass"
  user.verified = true
end

User.find_or_create_by!(email: "bob@example.com") do |user|
  user.username = "bob"
  user.password = "passpasspass"
  user.verified = true
end

User.find_or_create_by!(email: "susan@example.com") do |user|
  user.username = "susan"
  user.password = "passpasspass"
  user.verified = true
end

User.find_or_create_by!(email: "mike@example.com") do |user|
  user.username = "mike"
  user.password = "passpasspass"
  user.verified = true
end

puts "Created seed users: alice, bob, susan, mike"
puts "Note: These users will automatically get device keys when they sign in"
puts "Device keys are generated automatically on first sign-in for each device"
