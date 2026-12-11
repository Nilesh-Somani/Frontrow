#!/bin/bash
# Test seeder - creates test users for Phase 3 RBAC testing
# Usage: bash server/scripts/seed-test-users.sh

set -e

BASE_URL="http://localhost:3000/api"

echo "🌱 Seeding test users for RBAC testing..."

# Test user
echo "Creating test user..."
curl -s -X POST "$BASE_URL/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Test",
    "lastName": "User",
    "email": "testuser@example.com",
    "userId": "testuser",
    "password": "TestPass123!",
    "role": "user"
  }' | jq . > /tmp/test_user.json
echo "✓ Test user created"

# Test organizer
echo "Creating test organizer..."
curl -s -X POST "$BASE_URL/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Test",
    "lastName": "Organizer",
    "email": "testorg@example.com",
    "userId": "testorg",
    "password": "TestPass123!",
    "role": "organizer"
  }' | jq . > /tmp/test_organizer.json
echo "✓ Test organizer created"

# Note: Admin and SubAdmin require special handling (first admin can self-create)
echo ""
echo "📝 To create admin/subadmin users:"
echo "1. Create first admin via register (role: admin) when no admin exists"
echo "2. Then admin can create subadmin via separate endpoint"
echo ""
echo "✅ Test users seeded. Credentials saved to /tmp/"
echo "   - testuser@example.com / TestPass123!"
echo "   - testorg@example.com / TestPass123!"
