#!/bin/bash
# Phase 3 RBAC Test Runner
# Usage: bash server/scripts/run-rbac-tests.sh

BASE_URL="http://localhost:3000/api"
PASS=0
FAIL=0

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

test_endpoint() {
  local name=$1
  local method=$2
  local endpoint=$3
  local token=$4
  local body=$5
  local expected_code=$6
  
  echo -n "Testing: $name... "
  
  if [ -z "$token" ]; then
    response=$(curl -s -w "\n%{http_code}" -X "$method" "$BASE_URL$endpoint" \
      -H "Content-Type: application/json" \
      ${body:+-d "$body"})
  else
    response=$(curl -s -w "\n%{http_code}" -X "$method" "$BASE_URL$endpoint" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer $token" \
      ${body:+-d "$body"})
  fi
  
  http_code=$(echo "$response" | tail -n1)
  body=$(echo "$response" | head -n-1)
  
  if [ "$http_code" = "$expected_code" ]; then
    echo -e "${GREEN}✓ PASS${NC} (HTTP $http_code)"
    ((PASS++))
  else
    echo -e "${RED}✗ FAIL${NC} (Expected $expected_code, got $http_code)"
    echo "  Response: $body"
    ((FAIL++))
  fi
}

echo "======================================"
echo "Phase 3: RBAC Matrix Testing"
echo "======================================"
echo ""

# Auth flow
echo -e "${YELLOW}1. AUTH FLOW${NC}"
test_endpoint "Register user" "POST" "/auth/register" "" \
  '{"firstName":"Test","lastName":"User","email":"test1@example.com","userId":"test1","password":"Pass123!"}' "201"

test_endpoint "Login" "POST" "/auth/login" "" \
  '{"identifier":"testuser","password":"TestPass123!"}' "200"

# Read tokens (would need manual setup in real scenario)
echo ""
echo -e "${YELLOW}2. PROTECTED USER ENDPOINTS${NC}"
echo "(Requires valid token from login)"
echo "Get own profile should return 200 for any authenticated role"

echo ""
echo -e "${YELLOW}3. EVENT MANAGEMENT${NC}"
test_endpoint "Get events (public)" "GET" "/events" "" "" "200"
echo "Create event (organizer only) requires auth token"
echo "Event approval (admin/subadmin only) requires auth token"

echo ""
echo -e "${YELLOW}4. ADMIN OPERATIONS${NC}"
echo "Admin endpoints require admin or subAdmin role"
test_endpoint "Get admin events (no auth)" "GET" "/admin/events" "" "" "401"

echo ""
echo -e "${YELLOW}5. RBAC ENFORCEMENT${NC}"
echo "Endpoints requiring auth should return 401 without token"
test_endpoint "Protected endpoint without token" "GET" "/user/me" "" "" "401"

echo ""
echo "======================================"
echo -e "Results: ${GREEN}${PASS} passed${NC}, ${RED}${FAIL} failed${NC}"
echo "======================================"
echo ""
echo "📝 NEXT STEPS:"
echo "1. Copy token from login response"
echo "2. Export as: export TOKEN=<token>"
echo "3. Run authenticated tests with token in Authorization header"
echo ""
echo "See TESTING_CHECKLIST.md for full test scenarios"
