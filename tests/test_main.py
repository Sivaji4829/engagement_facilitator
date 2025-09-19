from fastapi.testclient import TestClient
from backend.main import app

# Create a synchronous test client
client = TestClient(app)

def test_get_engagement_report():
    """Test the main API endpoint for engagement reports."""
    # Make a simple, direct request
    response = client.get("/api/engagement-report")

    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    if data:
        assert "student_id" in data[0]
        assert "points" in data[0]

def test_download_report_csv():
    """Test the CSV report download endpoint."""
    # Make a simple, direct request
    response = client.get("/api/download-report?format=csv")

    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert "attachment; filename=engagement_report.csv" in response.headers["content-disposition"]