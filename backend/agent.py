# engagement_facilitator/backend/agent.py

import json
import random
from typing import Dict, Any, List
from .analysis_prompts import POST_ANALYSIS_PROMPT, OVERALL_ANALYSIS_PROMPT

# --- Mock LLM for Simulation ---
# In a real-world scenario, you would replace this with an actual LLM call
# (e.g., from langchain_openai, langchain_google_genai, etc.)
def mock_llm_call(prompt: str) -> str:
    """
    Simulates a call to a Large Language Model.
    It analyzes the prompt and returns a structured JSON response based on keywords.
    """
    if "POST_ANALYSIS_PROMPT" in prompt:
        # Simulate analysis of a single post
        sentiment = random.choice(["positive", "neutral", "negative"])
        relevance = round(random.uniform(0.4, 1.0), 1)
        depth = round(random.uniform(0.3, 1.0), 1)
        summary = f"The post shows {sentiment} sentiment with moderate depth."
        return json.dumps({
            "sentiment": sentiment,
            "relevance_score": relevance,
            "depth_score": depth,
            "engagement_summary": summary
        })
    elif "OVERALL_ANALYSIS_PROMPT" in prompt:
        # Simulate overall engagement analysis and intervention suggestion
        # This mock logic uses post_count to determine the pattern
        try:
            # A simple way to extract post_count for the simulation logic
            post_count_str = prompt.split("Total Posts: ")[1].split("\n")[0]
            post_count = int(post_count_str)
        except (IndexError, ValueError):
            post_count = 1

        if post_count >= 3:
            pattern = "Highly Engaged"
            suggestion = "Acknowledge their contribution publicly to encourage others."
        elif post_count == 2:
            pattern = "Moderately Engaged"
            suggestion = "Ask a follow-up question to their latest post to deepen the conversation."
        else:
            pattern = "At Risk of Disengagement"
            suggestion = "Send a private message checking in and offer a relevant resource to spark interest."

        return json.dumps({
            "engagement_pattern": pattern,
            "intervention_suggestion": suggestion
        })
    return "{}"


class EngagementAgent:
    """
    An agent that uses LangChain-style logic to analyze student engagement.
    """
    def analyze_single_post(self, post_content: str) -> Dict[str, Any]:
        """
        Analyzes a single forum post for engagement metrics.
        """
        prompt = POST_ANALYSIS_PROMPT.format(post_content=post_content)
        # In a real implementation, you would format the prompt and send it to an LLM.
        # Here we add a marker to help the mock function identify the prompt type.
        response_str = mock_llm_call("POST_ANALYSIS_PROMPT" + prompt)
        return json.loads(response_str)

    def get_overall_engagement_and_intervention(
        self,
        student_id: str,
        analyzed_posts: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Analyzes a student's overall performance and suggests an intervention.
        """
        if not analyzed_posts:
            return {
                "engagement_pattern": "At Risk of Disengagement",
                "intervention_suggestion": "Student has not posted yet. Encourage them to introduce themselves in the forum."
            }

        post_count = len(analyzed_posts)
        avg_relevance = sum(p['relevance_score'] for p in analyzed_posts) / post_count
        avg_depth = sum(p['depth_score'] for p in analyzed_posts) / post_count

        # Simplified sentiment averaging
        sentiments = [p['sentiment'] for p in analyzed_posts]
        avg_sentiment = max(set(sentiments), key=sentiments.count) # Mode

        prompt = OVERALL_ANALYSIS_PROMPT.format(
            student_id=student_id,
            post_count=post_count,
            avg_sentiment=avg_sentiment,
            avg_relevance=round(avg_relevance, 2),
            avg_depth=round(avg_depth, 2),
        )

        response_str = mock_llm_call("OVERALL_ANALYSIS_PROMPT" + prompt)
        return json.loads(response_str)