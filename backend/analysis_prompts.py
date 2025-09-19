# engagement_facilitator/backend/analysis_prompts.py

# Prompt to analyze a single student post for engagement cues.
POST_ANALYSIS_PROMPT = """
Analyze the following student forum post to determine the student's engagement level.
Consider sentiment (positive, neutral, negative), relevance to the topic, and depth of thought.

Forum Post:
"{post_content}"

Based on this post, provide a structured analysis in the following JSON format:
{{
  "sentiment": "positive | neutral | negative",
  "relevance_score": <A score from 0.1 to 1.0 indicating relevance>,
  "depth_score": <A score from 0.1 to 1.0 indicating intellectual depth>,
  "engagement_summary": "<A brief one-sentence summary of the student's engagement level in this post>"
}}
"""

# Prompt to synthesize overall engagement and suggest interventions.
OVERALL_ANALYSIS_PROMPT = """
You are an expert educational assistant. Analyze the summarized engagement data for a student over a period.
The data includes their total number of posts and their average sentiment, relevance, and depth scores.

Student Data:
- Student ID: {student_id}
- Total Posts: {post_count}
- Average Sentiment: {avg_sentiment}
- Average Relevance Score: {avg_relevance}
- Average Depth Score: {avg_depth}

Based on this data, identify the student's engagement pattern and suggest a personalized intervention for the educator.
Engagement patterns can be: 'Highly Engaged', 'Moderately Engaged', 'Passively Engaged', or 'At Risk of Disengagement'.

Provide a structured response in the following JSON format:
{{
  "engagement_pattern": "Highly Engaged | Moderately Engaged | Passively Engaged | At Risk of Disengagement",
  "intervention_suggestion": "<A specific, actionable intervention for the educator. For example: 'Send a direct message asking for their opinion on Topic X.', 'Suggest they review Resource Y.', 'Create a small poll about the last discussion.'>"
}}
"""