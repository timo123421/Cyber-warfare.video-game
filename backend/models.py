from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, JSON, Float
from sqlalchemy.orm import relationship, declarative_base
from datetime import datetime

Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="operator") # operator, admin, auditor
    created_at = Column(DateTime, default=datetime.utcnow)
    
    layouts = relationship("UILayout", back_populates="owner")
    runs = relationship("SimulationRun", back_populates="user")

class UILayout(Base):
    """Stores user preferences for draggable/resizable Gridster2 widgets."""
    __tablename__ = "ui_layouts"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String, default="Default Dashboard")
    # layout_data stores JSON coordinates and sizes for widgets
    layout_data = Column(JSON, nullable=False)
    is_active = Column(Boolean, default=True)
    
    owner = relationship("User", back_populates="layouts")

class SimulationRun(Base):
    """Tracks the history of simulation exercises."""
    __tablename__ = "simulation_runs"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    scenario_name = Column(String, nullable=False)
    start_time = Column(DateTime, default=datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    status = Column(String) # running, completed, failed
    
    user = relationship("User", back_populates="runs")
    scores = relationship("ExerciseScore", back_populates="run")

class ExerciseScore(Base):
    """Tracks performance metrics for Red, Blue, Purple, and White teams."""
    __tablename__ = "exercise_scores"
    
    id = Column(Integer, primary_key=True, index=True)
    run_id = Column(Integer, ForeignKey("simulation_runs.id"))
    
    # Blue Team Metrics
    mttd = Column(Float, default=0.0) # Mean Time to Detect
    mttr = Column(Float, default=0.0) # Mean Time to Respond
    blue_score = Column(Integer, default=0)
    
    # Red Team Metrics
    stealth_rating = Column(Float, default=1.0)
    progression_percent = Column(Float, default=0.0)
    red_score = Column(Integer, default=0)
    
    # Purple/White Team Metadata
    detection_gaps_identified = Column(Integer, default=0)
    roe_violations = Column(Integer, default=0)
    
    run = relationship("SimulationRun", back_populates="scores")
