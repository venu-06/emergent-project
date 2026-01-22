import requests
import sys
import json
import time
from datetime import datetime

class ProactiveProjectManagerTester:
    def __init__(self, base_url="https://codetracker-26.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.user_data = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)

        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers, timeout=30)

            success = response.status_code == expected_status
            
            if success:
                self.log_test(name, True)
                try:
                    return True, response.json()
                except:
                    return True, response.text
            else:
                error_msg = f"Expected {expected_status}, got {response.status_code}"
                try:
                    error_detail = response.json()
                    error_msg += f" - {error_detail}"
                except:
                    error_msg += f" - {response.text[:200]}"
                
                self.log_test(name, False, error_msg)
                return False, {}

        except Exception as e:
            self.log_test(name, False, f"Request failed: {str(e)}")
            return False, {}

    def test_signup_email(self):
        """Test email signup"""
        timestamp = int(time.time())
        signup_data = {
            "name": f"Test User {timestamp}",
            "email": f"test{timestamp}@example.com",
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "Email Signup",
            "POST",
            "auth/signup",
            200,
            data=signup_data
        )
        
        if success and 'token' in response:
            self.token = response['token']
            self.user_data = response['user']
            return True
        return False

    def test_signup_phone(self):
        """Test phone signup"""
        timestamp = int(time.time())
        signup_data = {
            "name": f"Phone User {timestamp}",
            "phone": f"+1555{timestamp % 10000:04d}",
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "Phone Signup",
            "POST",
            "auth/signup",
            200,
            data=signup_data
        )
        
        return success and 'token' in response

    def test_login_email(self):
        """Test email login"""
        if not self.user_data or not self.user_data.get('email'):
            return False
            
        login_data = {
            "email": self.user_data['email'],
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "Email Login",
            "POST",
            "auth/login",
            200,
            data=login_data
        )
        
        return success and 'token' in response

    def test_dashboard_stats(self):
        """Test dashboard stats endpoint"""
        success, response = self.run_test(
            "Dashboard Stats",
            "GET",
            "dashboard/stats",
            200
        )
        
        if success:
            required_fields = ['total_projects', 'active_projects', 'completed_projects', 'upcoming_deadlines']
            for field in required_fields:
                if field not in response:
                    self.log_test("Dashboard Stats - Field Check", False, f"Missing field: {field}")
                    return False
            self.log_test("Dashboard Stats - Field Check", True)
        
        return success

    def test_create_project(self):
        """Test project creation with AI analysis"""
        project_data = {
            "title": "Test E-commerce Platform",
            "description": "Build a full-stack e-commerce platform with user authentication, product catalog, shopping cart, payment integration using React, Node.js, and MongoDB. Include admin dashboard for inventory management."
        }
        
        print("   Note: This test may take 10-15 seconds due to AI analysis...")
        success, response = self.run_test(
            "Create Project (AI Analysis)",
            "POST",
            "projects",
            200,
            data=project_data
        )
        
        if success:
            required_fields = ['project_id', 'title', 'skill_stack', 'phases', 'completion_percentage']
            for field in required_fields:
                if field not in response:
                    self.log_test("Project Creation - Field Check", False, f"Missing field: {field}")
                    return False, None
            
            # Verify AI generated content
            if not response.get('skill_stack') or len(response['skill_stack']) == 0:
                self.log_test("Project Creation - AI Skill Stack", False, "No skill stack generated")
                return False, None
            
            if not response.get('phases') or len(response['phases']) == 0:
                self.log_test("Project Creation - AI Phases", False, "No phases generated")
                return False, None
            
            self.log_test("Project Creation - AI Content Check", True)
            return True, response['project_id']
        
        return False, None

    def test_get_projects(self):
        """Test getting projects list"""
        success, response = self.run_test(
            "Get All Projects",
            "GET",
            "projects",
            200
        )
        
        if success and isinstance(response, list):
            self.log_test("Get Projects - Response Format", True)
            return True
        elif success:
            self.log_test("Get Projects - Response Format", False, "Response is not a list")
        
        return success

    def test_get_active_projects(self):
        """Test getting active projects"""
        success, response = self.run_test(
            "Get Active Projects",
            "GET",
            "projects?status=active",
            200
        )
        
        return success

    def test_get_completed_projects(self):
        """Test getting completed projects"""
        success, response = self.run_test(
            "Get Completed Projects",
            "GET",
            "projects?status=completed",
            200
        )
        
        return success

    def test_get_project_detail(self, project_id):
        """Test getting project details"""
        if not project_id:
            self.log_test("Get Project Detail", False, "No project ID available")
            return False, None
        
        success, response = self.run_test(
            "Get Project Detail",
            "GET",
            f"projects/{project_id}",
            200
        )
        
        if success:
            required_fields = ['project_id', 'title', 'phases', 'completion_percentage']
            for field in required_fields:
                if field not in response:
                    self.log_test("Project Detail - Field Check", False, f"Missing field: {field}")
                    return False, None
            
            self.log_test("Project Detail - Field Check", True)
            return True, response
        
        return False, None

    def test_phase_feedback(self, project_id, project_data):
        """Test submitting phase feedback"""
        if not project_id or not project_data:
            self.log_test("Phase Feedback", False, "No project data available")
            return False
        
        # Find an active phase
        active_phase = None
        for phase in project_data.get('phases', []):
            if phase.get('status') == 'active':
                active_phase = phase
                break
        
        if not active_phase:
            self.log_test("Phase Feedback", False, "No active phase found")
            return False
        
        feedback_data = {
            "status": "completed",
            "notes": "Test feedback - phase completed successfully"
        }
        
        success, response = self.run_test(
            "Submit Phase Feedback",
            "POST",
            f"projects/{project_id}/phases/{active_phase['phase_id']}/feedback",
            200,
            data=feedback_data
        )
        
        if success and 'completion_percentage' in response:
            self.log_test("Phase Feedback - Response Check", True)
            return True
        elif success:
            self.log_test("Phase Feedback - Response Check", False, "Missing completion_percentage in response")
        
        return success

    def test_invalid_endpoints(self):
        """Test error handling for invalid endpoints"""
        # Test invalid project ID
        success, response = self.run_test(
            "Invalid Project ID",
            "GET",
            "projects/invalid-id",
            404
        )
        
        # Test unauthorized access (without token)
        old_token = self.token
        self.token = None
        success2, response2 = self.run_test(
            "Unauthorized Access",
            "GET",
            "dashboard/stats",
            401
        )
        self.token = old_token
        
        return success and success2

    def run_all_tests(self):
        """Run comprehensive test suite"""
        print("🚀 Starting Proactive Project Manager API Tests")
        print(f"   Backend URL: {self.base_url}")
        print("=" * 60)
        
        # Authentication Tests
        print("\n📝 AUTHENTICATION TESTS")
        if not self.test_signup_email():
            print("❌ Email signup failed - stopping tests")
            return False
        
        self.test_signup_phone()
        self.test_login_email()
        
        # Dashboard Tests
        print("\n📊 DASHBOARD TESTS")
        self.test_dashboard_stats()
        
        # Project Management Tests
        print("\n📁 PROJECT MANAGEMENT TESTS")
        self.test_get_projects()
        self.test_get_active_projects()
        self.test_get_completed_projects()
        
        # AI Project Creation Test
        print("\n🤖 AI INTEGRATION TESTS")
        project_created, project_id = self.test_create_project()
        
        if project_created:
            # Project Detail Tests
            print("\n🔍 PROJECT DETAIL TESTS")
            detail_success, project_data = self.test_get_project_detail(project_id)
            
            if detail_success:
                # Phase Feedback Tests
                print("\n💬 PHASE FEEDBACK TESTS")
                self.test_phase_feedback(project_id, project_data)
        
        # Error Handling Tests
        print("\n⚠️  ERROR HANDLING TESTS")
        self.test_invalid_endpoints()
        
        # Print Results
        print("\n" + "=" * 60)
        print(f"📊 TEST RESULTS: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print(f"❌ {self.tests_run - self.tests_passed} tests failed")
            print("\nFailed tests:")
            for result in self.test_results:
                if not result['success']:
                    print(f"   - {result['test']}: {result['details']}")
            return False

def main():
    tester = ProactiveProjectManagerTester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())