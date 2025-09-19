# engagement_facilitator/tests/test_agent.py
import pytest
from backend.agent import EngagementAgent

@pytest.fixture
def agent():
    return EngagementAgent()

def test_analyze_single_post(agent):
    """Test that analyzing a single post returns the correct structure."""
    post_content = "This is a test post."
    result = agent.analyze_single_post(post_content)
    
    assert isinstance(result, dict)
    assert "sentiment" in result
    assert "relevance_score" in result
    assert "depth_score" in result
    assert 0.0 <= result["relevance_score"] <= 1.0
    assert 0.0 <= result["depth_score"] <= 1.0

def test_get_overall_engagement_and_intervention(agent):
    """Test that the overall analysis returns the correct structure."""
    analyzed_posts = [agent.analyze_single_post("Test")]
    result = agent.get_overall_engagement_and_intervention("student_test", analyzed_posts)
    
    assert isinstance(result, dict)
    assert "engagement_pattern" in result
    assert "intervention_suggestion" in result