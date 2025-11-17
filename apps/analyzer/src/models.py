"""
Pydantic models for API requests and responses
"""

from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class AnalysisJobStatus(str, Enum):
    """Status of analysis job"""
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class TestName(str, Enum):
    """Available statistical tests"""
    FREQUENCY = "frequency"
    ENTROPY = "entropy"
    RUNS = "runs"
    AUTOCORRELATION = "autocorrelation"
    CROSS_CORRELATION = "cross_correlation"
    CHI_SQUARE = "chi_square"


class CreateJobRequest(BaseModel):
    """Request to create a new analysis job"""
    device_ids: Optional[List[str]] = Field(
        default=None,
        description="List of device IDs to analyze. If null, analyzes all devices."
    )
    time_range_start: datetime = Field(description="Start of time range (ISO 8601)")
    time_range_end: datetime = Field(description="End of time range (ISO 8601)")
    test_names: List[TestName] = Field(
        description="List of tests to run",
        min_length=1
    )
    parameters: Dict[str, Any] = Field(
        default_factory=dict,
        description="Additional test parameters"
    )


class AnalysisJobResponse(BaseModel):
    """Response for analysis job"""
    id: str
    user_id: str
    device_ids: List[str]
    time_range_start: datetime
    time_range_end: datetime
    test_names: List[str]
    parameters: Dict[str, Any]
    status: AnalysisJobStatus
    error_message: Optional[str]
    created_at: datetime
    started_at: Optional[datetime]
    completed_at: Optional[datetime]

    class Config:
        from_attributes = True


class AnalysisResultResponse(BaseModel):
    """Response for individual analysis result"""
    id: str
    job_id: str
    test_name: str
    device_id: Optional[str]
    summary: Dict[str, Any]
    metrics: Dict[str, Any]
    created_at: datetime

    class Config:
        from_attributes = True


class JobWithResults(BaseModel):
    """Job response with results included"""
    job: AnalysisJobResponse
    results: List[AnalysisResultResponse]


class TestInfo(BaseModel):
    """Information about an available test"""
    name: str
    description: str
    parameters: Dict[str, Any]


class HealthResponse(BaseModel):
    """Health check response"""
    status: str
    database: str
    timestamp: datetime
