from fastapi import FastAPI, APIRouter, HTTPException, Depends, BackgroundTasks, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import asyncio
from emergentintegrations.llm.chat import LlmChat, UserMessage
import resend
import json
from twilio.rest import Client as TwilioClient

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# API Keys
GEMINI_API_KEY = os.environ['GEMINI_API_KEY']
RESEND_API_KEY = os.environ['RESEND_API_KEY']
SENDER_EMAIL = os.environ['SENDER_EMAIL']
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = os.environ['JWT_ALGORITHM']

# Initialize services
resend.api_key = RESEND_API_KEY
twilio_client = TwilioClient(
    os.environ['TWILIO_ACCOUNT_SID'],
    os.environ['TWILIO_AUTH_TOKEN']
)
TWILIO_PHONE = os.environ['TWILIO_PHONE_NUMBER']

# Create the main app without a prefix
app = FastAPI()
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# Models
class SignupRequest(BaseModel):
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    password: str
    name: str

class LoginRequest(BaseModel):
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    password: str

class UserResponse(BaseModel):
    user_id: str
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    created_at: str

class AuthResponse(BaseModel):
    token: str
    user: UserResponse

class ProjectCreate(BaseModel):
    title: str
    description: str

class Phase(BaseModel):
    phase_id: str
    name: str
    description: str
    estimated_hours: int
    deadline: str
    status: str = "pending"
    feedback_requested_at: Optional[str] = None
    feedback_given: bool = False

class ProjectResponse(BaseModel):
    project_id: str
    user_id: str
    title: str
    description: str
    skill_stack: List[str]
    phases: List[Phase]
    status: str
    completion_percentage: int = 0
    created_at: str
    completed_at: Optional[str] = None

class FeedbackRequest(BaseModel):
    status: str
    notes: Optional[str] = None

# Auth functions
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=30)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")

# Notification functions
async def send_email_notification(email: str, subject: str, html_content: str):
    try:
        params = {
            "from": SENDER_EMAIL,
            "to": [email],
            "subject": subject,
            "html": html_content
        }
        await asyncio.to_thread(resend.Emails.send, params)
    except Exception as e:
        logging.error(f"Failed to send email: {str(e)}")

async def send_sms_notification(phone: str, message: str):
    try:
        await asyncio.to_thread(
            twilio_client.messages.create,
            body=message,
            from_=TWILIO_PHONE,
            to=phone
        )
    except Exception as e:
        logging.error(f"Failed to send SMS: {str(e)}")

# Auth routes
@api_router.post("/auth/signup", response_model=AuthResponse)
async def signup(request: SignupRequest):
    if not request.email and not request.phone:
        raise HTTPException(status_code=400, detail="Email or phone required")
    
    # Check if user exists
    query = {}
    if request.email:
        query["email"] = request.email
    if request.phone:
        query["phone"] = request.phone
    
    existing = await db.users.find_one(query)
    if existing:
        raise HTTPException(status_code=400, detail="User already exists")
    
    user_id = str(uuid.uuid4())
    user_doc = {
        "user_id": user_id,
        "name": request.name,
        "email": request.email,
        "phone": request.phone,
        "password_hash": hash_password(request.password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    
    await db.users.insert_one(user_doc)
    
    token = create_token(user_id)
    user_response = UserResponse(
        user_id=user_id,
        name=request.name,
        email=request.email,
        phone=request.phone,
        created_at=user_doc["created_at"]
    )
    
    return AuthResponse(token=token, user=user_response)

@api_router.post("/auth/login", response_model=AuthResponse)
async def login(request: LoginRequest):
    if not request.email and not request.phone:
        raise HTTPException(status_code=400, detail="Email or phone required")
    
    query = {}
    if request.email:
        query["email"] = request.email
    if request.phone:
        query["phone"] = request.phone
    
    user = await db.users.find_one(query, {"_id": 0})
    if not user or not verify_password(request.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["user_id"])
    user_response = UserResponse(
        user_id=user["user_id"],
        name=user["name"],
        email=user.get("email"),
        phone=user.get("phone"),
        created_at=user["created_at"]
    )
    
    return AuthResponse(token=token, user=user_response)

# Project routes
@api_router.post("/projects", response_model=ProjectResponse)
async def create_project(
    request: ProjectCreate,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user)
):
    project_id = str(uuid.uuid4())
    
    # Use Gemini to analyze the project
    chat = LlmChat(
        api_key=GEMINI_API_KEY,
        session_id=f"project_{project_id}",
        system_message="You are a project planning expert. Analyze project descriptions and provide skill stack, phases, and time estimates."
    ).with_model("gemini", "gemini-3-flash-preview")
    
    prompt = f"""Analyze this project and provide a JSON response with:
1. skill_stack: Array of required technologies/skills
2. phases: Array of objects with name, description, and estimated_hours for each phase

Project Title: {request.title}
Project Description: {request.description}

Respond ONLY with valid JSON in this format:
{{
  "skill_stack": ["skill1", "skill2"],
  "phases": [
    {{"name": "Phase 1", "description": "...", "estimated_hours": 40}}
  ]
}}"""
    
    try:
        response = await chat.send_message(UserMessage(text=prompt))
        analysis = json.loads(response)
    except Exception as e:
        logging.error(f"AI analysis failed: {str(e)}")
        # Fallback
        analysis = {
            "skill_stack": ["General Development"],
            "phases": [
                {"name": "Planning", "description": "Initial planning", "estimated_hours": 20},
                {"name": "Development", "description": "Core development", "estimated_hours": 80},
                {"name": "Testing", "description": "Quality assurance", "estimated_hours": 40}
            ]
        }
    
    # Create phases with deadlines
    current_time = datetime.now(timezone.utc)
    phases = []
    cumulative_hours = 0
    
    for idx, phase_data in enumerate(analysis["phases"]):
        cumulative_hours += phase_data["estimated_hours"]
        deadline = current_time + timedelta(hours=cumulative_hours)
        
        phases.append({
            "phase_id": str(uuid.uuid4()),
            "name": phase_data["name"],
            "description": phase_data["description"],
            "estimated_hours": phase_data["estimated_hours"],
            "deadline": deadline.isoformat(),
            "status": "pending" if idx > 0 else "active",
            "feedback_requested_at": None,
            "feedback_given": False
        })
    
    project_doc = {
        "project_id": project_id,
        "user_id": current_user["user_id"],
        "title": request.title,
        "description": request.description,
        "skill_stack": analysis["skill_stack"],
        "phases": phases,
        "status": "active",
        "completion_percentage": 0,
        "created_at": current_time.isoformat(),
        "completed_at": None
    }
    
    await db.projects.insert_one(project_doc)
    
    # Send welcome notification
    background_tasks.add_task(
        notify_user,
        current_user,
        f"Project Created: {request.title}",
        f"Your project '{request.title}' has been created with {len(phases)} phases. First phase deadline: {phases[0]['deadline'][:16]}"
    )
    
    return ProjectResponse(**{k: v for k, v in project_doc.items() if k != "_id"})

@api_router.get("/projects", response_model=List[ProjectResponse])
async def get_projects(
    status: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    query = {"user_id": current_user["user_id"]}
    if status:
        query["status"] = status
    
    projects = await db.projects.find(query, {"_id": 0}).to_list(1000)
    return [ProjectResponse(**p) for p in projects]

@api_router.get("/projects/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: str,
    current_user: dict = Depends(get_current_user)
):
    project = await db.projects.find_one(
        {"project_id": project_id, "user_id": current_user["user_id"]},
        {"_id": 0}
    )
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    return ProjectResponse(**project)

@api_router.post("/projects/{project_id}/phases/{phase_id}/feedback")
async def submit_phase_feedback(
    project_id: str,
    phase_id: str,
    feedback: FeedbackRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user)
):
    project = await db.projects.find_one(
        {"project_id": project_id, "user_id": current_user["user_id"]},
        {"_id": 0}
    )
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Update phase status
    phases = project["phases"]
    phase_idx = next((i for i, p in enumerate(phases) if p["phase_id"] == phase_id), None)
    
    if phase_idx is None:
        raise HTTPException(status_code=404, detail="Phase not found")
    
    phases[phase_idx]["status"] = feedback.status
    phases[phase_idx]["feedback_given"] = True
    
    # If completed, activate next phase
    if feedback.status == "completed" and phase_idx < len(phases) - 1:
        phases[phase_idx + 1]["status"] = "active"
    
    # Calculate completion percentage
    completed_phases = sum(1 for p in phases if p["status"] == "completed")
    completion_percentage = int((completed_phases / len(phases)) * 100)
    
    # Check if project is complete
    project_status = project["status"]
    completed_at = project.get("completed_at")
    
    if completion_percentage >= 70:
        project_status = "completed"
        completed_at = datetime.now(timezone.utc).isoformat()
    
    await db.projects.update_one(
        {"project_id": project_id},
        {
            "$set": {
                "phases": phases,
                "completion_percentage": completion_percentage,
                "status": project_status,
                "completed_at": completed_at
            }
        }
    )
    
    # Notify user
    if project_status == "completed":
        background_tasks.add_task(
            notify_user,
            current_user,
            f"Project Completed: {project['title']}",
            f"Congratulations! Your project '{project['title']}' is now {completion_percentage}% complete and has been moved to completed projects."
        )
    
    return {"message": "Feedback submitted", "completion_percentage": completion_percentage}

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(current_user: dict = Depends(get_current_user)):
    user_id = current_user["user_id"]
    
    total_projects = await db.projects.count_documents({"user_id": user_id})
    active_projects = await db.projects.count_documents({"user_id": user_id, "status": "active"})
    completed_projects = await db.projects.count_documents({"user_id": user_id, "status": "completed"})
    
    # Get upcoming deadlines
    projects = await db.projects.find(
        {"user_id": user_id, "status": "active"},
        {"_id": 0}
    ).to_list(1000)
    
    upcoming_deadlines = []
    for project in projects:
        for phase in project["phases"]:
            if phase["status"] == "active":
                upcoming_deadlines.append({
                    "project_title": project["title"],
                    "phase_name": phase["name"],
                    "deadline": phase["deadline"]
                })
    
    upcoming_deadlines.sort(key=lambda x: x["deadline"])
    
    return {
        "total_projects": total_projects,
        "active_projects": active_projects,
        "completed_projects": completed_projects,
        "upcoming_deadlines": upcoming_deadlines[:5]
    }

async def notify_user(user: dict, subject: str, message: str):
    if user.get("email"):
        await send_email_notification(
            user["email"],
            subject,
            f"<html><body><h2>{subject}</h2><p>{message}</p></body></html>"
        )
    
    if user.get("phone"):
        await send_sms_notification(user["phone"], f"{subject}: {message}")

# Background task to check deadlines
async def check_deadlines_task():
    while True:
        try:
            current_time = datetime.now(timezone.utc)
            
            # Find projects with phases near deadline
            projects = await db.projects.find({"status": "active"}, {"_id": 0}).to_list(10000)
            
            for project in projects:
                user = await db.users.find_one({"user_id": project["user_id"]}, {"_id": 0})
                if not user:
                    continue
                
                for phase in project["phases"]:
                    if phase["status"] != "active":
                        continue
                    
                    deadline = datetime.fromisoformat(phase["deadline"])
                    time_remaining = deadline - current_time
                    
                    # If deadline passed and no feedback given, request feedback
                    if time_remaining.total_seconds() < 0 and not phase["feedback_given"]:
                        if not phase.get("feedback_requested_at"):
                            await notify_user(
                                user,
                                f"Phase Deadline Passed: {project['title']}",
                                f"The deadline for phase '{phase['name']}' has passed. Please provide feedback on your progress."
                            )
                            
                            # Mark as feedback requested
                            await db.projects.update_one(
                                {"project_id": project["project_id"], "phases.phase_id": phase["phase_id"]},
                                {"$set": {"phases.$.feedback_requested_at": current_time.isoformat()}}
                            )
                    
                    # Warning 24 hours before deadline
                    elif 0 < time_remaining.total_seconds() < 86400 and not phase.get("warning_sent"):
                        await notify_user(
                            user,
                            f"Deadline Approaching: {project['title']}",
                            f"You have less than 24 hours remaining for phase '{phase['name']}'"
                        )
                        
                        await db.projects.update_one(
                            {"project_id": project["project_id"], "phases.phase_id": phase["phase_id"]},
                            {"$set": {"phases.$.warning_sent": True}}
                        )
            
            await asyncio.sleep(3600)  # Check every hour
        except Exception as e:
            logging.error(f"Deadline check error: {str(e)}")
            await asyncio.sleep(3600)

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(check_deadlines_task())

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()