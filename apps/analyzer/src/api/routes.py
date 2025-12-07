"""
API routes for analyzer service
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Header
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import List, Optional
import uuid
import json
from datetime import datetime

from ..database import get_db
from ..models import (
    CreateJobRequest,
    AnalysisJobResponse,
    AnalysisResultResponse,
    JobWithResults,
    TestInfo,
    AnalysisJobStatus,
)
from ..services.analyzer import AnalysisService
from ..config import settings


router = APIRouter()


def verify_api_key(x_api_key: Optional[str] = Header(None)):
    """Verify API key for authenticated endpoints"""
    if x_api_key != settings.api_key:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return x_api_key


@router.get("/tests", response_model=List[TestInfo])
async def list_available_tests():
    """
    Get list of available statistical tests.
    """
    tests = [
        {
            "name": "frequency",
            "description": "Frequency (Monobit) test - checks proportion of 1s vs 0s",
            "parameters": {},
        },
        {
            "name": "entropy",
            "description": "Shannon entropy estimation - measures randomness",
            "parameters": {},
        },
        {
            "name": "runs",
            "description": "Runs test - checks for expected number of bit runs",
            "parameters": {},
        },
        {
            "name": "autocorrelation",
            "description": "Autocorrelation test - detects patterns over time",
            "parameters": {
                "max_lag": "Maximum time lag to test (default: 100)",
            },
        },
        {
            "name": "cross_correlation",
            "description": "Cross-correlation between devices - detects spatial coherence",
            "parameters": {
                "max_lag": "Maximum time lag to test (default: 100)",
            },
        },
    ]

    return tests


@router.post("/jobs", response_model=AnalysisJobResponse)
async def create_analysis_job(
    request: CreateJobRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    api_key: str = Depends(verify_api_key),
    x_user_id: Optional[str] = Header(None),
):
    """
    Create a new analysis job.

    The job will be queued and executed asynchronously.
    """
    job_id = str(uuid.uuid4())

    # User ID comes from authenticated request (passed via header from frontend)
    user_id = x_user_id or "00000000-0000-0000-0000-000000000000"

    device_ids = request.device_ids or []

    # Insert job into database
    db.execute(
        text("""
            INSERT INTO analysis_jobs
            (id, user_id, device_ids, time_range_start, time_range_end, test_names, parameters, status, created_at)
            VALUES (:id, :user_id, :device_ids, :start, :end, :tests, :params, 'queued', NOW())
        """),
        {
            "id": job_id,
            "user_id": user_id,
            "device_ids": device_ids,
            "start": request.time_range_start,
            "end": request.time_range_end,
            "tests": [t.value for t in request.test_names],
            "params": json.dumps(request.parameters),
        }
    )
    db.commit()

    # Execute job in background
    analyzer = AnalysisService(db)
    background_tasks.add_task(analyzer.execute_analysis_job, job_id)

    # Fetch and return created job
    return await get_job(job_id, db)


@router.get("/jobs/{job_id}", response_model=JobWithResults)
async def get_job(
    job_id: str,
    db: Session = Depends(get_db),
):
    """
    Get analysis job status and results.
    """
    # Fetch job
    job_result = db.execute(
        text("""
            SELECT id, user_id, device_ids, time_range_start, time_range_end,
                   test_names, parameters, status, error_message,
                   created_at, started_at, completed_at
            FROM analysis_jobs
            WHERE id = :job_id
        """),
        {"job_id": job_id}
    ).fetchone()

    if not job_result:
        raise HTTPException(status_code=404, detail="Job not found")

    job_dict = dict(job_result._mapping)

    # Fetch results
    results_query = db.execute(
        text("""
            SELECT id, job_id, test_name, device_id, summary, metrics, created_at
            FROM analysis_results
            WHERE job_id = :job_id
            ORDER BY created_at
        """),
        {"job_id": job_id}
    )

    results = []
    for row in results_query.fetchall():
        result_dict = dict(row._mapping)

        # Parse JSON fields
        if isinstance(result_dict["summary"], str):
            result_dict["summary"] = json.loads(result_dict["summary"])
        if isinstance(result_dict["metrics"], str):
            result_dict["metrics"] = json.loads(result_dict["metrics"])

        results.append(AnalysisResultResponse(**result_dict))

    # Parse parameters if string
    if isinstance(job_dict["parameters"], str):
        job_dict["parameters"] = json.loads(job_dict["parameters"])

    job = AnalysisJobResponse(**job_dict)

    return JobWithResults(job=job, results=results)


@router.get("/jobs", response_model=List[AnalysisJobResponse])
async def list_jobs(
    status: Optional[AnalysisJobStatus] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    x_user_id: Optional[str] = Header(None),
):
    """
    List analysis jobs.

    Args:
        status: Filter by job status (optional)
        limit: Maximum number of jobs to return (default: 50)
    """
    # Filter by user_id for multi-tenant isolation
    user_filter = "AND user_id = :user_id" if x_user_id else ""

    if status:
        query = text(f"""
            SELECT id, user_id, device_ids, time_range_start, time_range_end,
                   test_names, parameters, status, error_message,
                   created_at, started_at, completed_at
            FROM analysis_jobs
            WHERE status = :status {user_filter}
            ORDER BY created_at DESC
            LIMIT :limit
        """)
        params = {"status": status.value, "limit": limit, "user_id": x_user_id}
    else:
        query = text(f"""
            SELECT id, user_id, device_ids, time_range_start, time_range_end,
                   test_names, parameters, status, error_message,
                   created_at, started_at, completed_at
            FROM analysis_jobs
            WHERE 1=1 {user_filter}
            ORDER BY created_at DESC
            LIMIT :limit
        """)
        params = {"limit": limit, "user_id": x_user_id}

    result = db.execute(query, params)
    jobs = []

    for row in result.fetchall():
        job_dict = dict(row._mapping)

        # Parse parameters if string
        if isinstance(job_dict["parameters"], str):
            job_dict["parameters"] = json.loads(job_dict["parameters"])

        jobs.append(AnalysisJobResponse(**job_dict))

    return jobs
