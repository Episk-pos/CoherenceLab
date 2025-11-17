"""
Analysis service
Orchestrates running tests on entropy data
"""

from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import List, Dict, Any, Optional
from datetime import datetime
import json

from ..tests import (
    frequency_test,
    entropy_test,
    runs_test,
    autocorrelation_test,
    cross_correlation_test,
)


class AnalysisService:
    """Service for running statistical tests on entropy data"""

    def __init__(self, db: Session):
        self.db = db

    def fetch_entropy_data(
        self,
        device_ids: Optional[List[str]],
        time_range_start: datetime,
        time_range_end: datetime,
        limit: int = 10000,
    ) -> Dict[str, bytes]:
        """
        Fetch entropy samples from database.

        Args:
            device_ids: List of device IDs (None = all devices)
            time_range_start: Start of time range
            time_range_end: End of time range
            limit: Maximum number of samples per device

        Returns:
            Dictionary mapping device_id -> concatenated sample data
        """
        # Build query
        query = text("""
            SELECT device_id, sample_data
            FROM entropy_samples
            WHERE timestamp >= :start_time
              AND timestamp <= :end_time
              AND (:device_ids IS NULL OR device_id = ANY(:device_ids))
            ORDER BY device_id, timestamp
            LIMIT :limit
        """)

        params = {
            "start_time": time_range_start,
            "end_time": time_range_end,
            "device_ids": device_ids,
            "limit": limit,
        }

        result = self.db.execute(query, params)
        rows = result.fetchall()

        # Group by device
        device_data: Dict[str, List[bytes]] = {}

        for device_id, sample_data in rows:
            if device_id not in device_data:
                device_data[device_id] = []
            device_data[device_id].append(bytes(sample_data))

        # Concatenate samples for each device
        return {
            device_id: b"".join(samples)
            for device_id, samples in device_data.items()
        }

    def run_test(
        self,
        test_name: str,
        data: bytes,
        parameters: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Run a single test on data.

        Args:
            test_name: Name of test to run
            data: Binary data to analyze
            parameters: Additional test parameters

        Returns:
            Test results dictionary
        """
        if test_name == "frequency":
            return frequency_test(data)

        elif test_name == "entropy":
            return entropy_test(data)

        elif test_name == "runs":
            return runs_test(data)

        elif test_name == "autocorrelation":
            max_lag = parameters.get("max_lag", 100)
            return autocorrelation_test(data, max_lag=max_lag)

        else:
            return {
                "error": f"Unknown test: {test_name}",
                "pass": False,
            }

    def run_cross_correlation(
        self,
        device_data: Dict[str, bytes],
        parameters: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        """
        Run cross-correlation between all pairs of devices.

        Args:
            device_data: Dictionary mapping device_id -> data
            parameters: Test parameters

        Returns:
            List of results for each device pair
        """
        results = []
        device_ids = list(device_data.keys())
        max_lag = parameters.get("max_lag", 100)

        # Compare all pairs
        for i, device1 in enumerate(device_ids):
            for device2 in device_ids[i + 1:]:
                data1 = device_data[device1]
                data2 = device_data[device2]

                result = cross_correlation_test(data1, data2, max_lag=max_lag)
                result["device1_id"] = device1
                result["device2_id"] = device2

                results.append(result)

        return results

    def execute_analysis_job(self, job_id: str) -> None:
        """
        Execute an analysis job.

        Args:
            job_id: UUID of analysis job
        """
        # Fetch job details
        job_query = text("""
            SELECT id, device_ids, time_range_start, time_range_end, test_names, parameters
            FROM analysis_jobs
            WHERE id = :job_id
        """)

        job = self.db.execute(job_query, {"job_id": job_id}).fetchone()

        if not job:
            raise ValueError(f"Job not found: {job_id}")

        job_dict = dict(job._mapping)
        device_ids = job_dict["device_ids"] if job_dict["device_ids"] else None
        time_range_start = job_dict["time_range_start"]
        time_range_end = job_dict["time_range_end"]
        test_names = job_dict["test_names"]
        parameters = json.loads(job_dict["parameters"]) if isinstance(job_dict["parameters"], str) else job_dict["parameters"]

        # Update job status to running
        self.db.execute(
            text("UPDATE analysis_jobs SET status = 'running', started_at = NOW() WHERE id = :job_id"),
            {"job_id": job_id}
        )
        self.db.commit()

        try:
            # Fetch entropy data
            device_data = self.fetch_entropy_data(
                device_ids,
                time_range_start,
                time_range_end,
            )

            if not device_data:
                raise ValueError("No data found for the specified criteria")

            # Run tests on each device
            for test_name in test_names:
                if test_name == "cross_correlation":
                    # Special case: cross-correlation between devices
                    results = self.run_cross_correlation(device_data, parameters)

                    for result in results:
                        # Store result
                        self.store_result(
                            job_id,
                            test_name,
                            None,  # No specific device
                            {
                                "device1_id": result.pop("device1_id"),
                                "device2_id": result.pop("device2_id"),
                            },
                            result,
                        )
                else:
                    # Run test on each device
                    for device_id, data in device_data.items():
                        result = self.run_test(test_name, data, parameters)

                        # Store result
                        self.store_result(
                            job_id,
                            test_name,
                            device_id,
                            result,
                            {},
                        )

            # Mark job as completed
            self.db.execute(
                text("UPDATE analysis_jobs SET status = 'completed', completed_at = NOW() WHERE id = :job_id"),
                {"job_id": job_id}
            )
            self.db.commit()

        except Exception as e:
            # Mark job as failed
            self.db.execute(
                text("""
                    UPDATE analysis_jobs
                    SET status = 'failed', error_message = :error, completed_at = NOW()
                    WHERE id = :job_id
                """),
                {"job_id": job_id, "error": str(e)}
            )
            self.db.commit()
            raise

    def store_result(
        self,
        job_id: str,
        test_name: str,
        device_id: Optional[str],
        summary: Dict[str, Any],
        metrics: Dict[str, Any],
    ) -> None:
        """
        Store analysis result in database.

        Args:
            job_id: Job UUID
            test_name: Name of test
            device_id: Device UUID (None for aggregate results)
            summary: Summary statistics
            metrics: Detailed metrics
        """
        import uuid

        result_id = str(uuid.uuid4())

        self.db.execute(
            text("""
                INSERT INTO analysis_results
                (id, job_id, test_name, device_id, summary, metrics, created_at)
                VALUES (:id, :job_id, :test_name, :device_id, :summary, :metrics, NOW())
            """),
            {
                "id": result_id,
                "job_id": job_id,
                "test_name": test_name,
                "device_id": device_id,
                "summary": json.dumps(summary),
                "metrics": json.dumps(metrics),
            }
        )
        self.db.commit()
