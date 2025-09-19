import asyncio
import json
import random
import re
from contextlib import asynccontextmanager
from datetime import datetime
from io import BytesIO, StringIO
from pathlib import Path
from typing import Any, Dict, List

import fitz  # PyMuPDF
import nltk
import pandas as pd
from fastapi import (FastAPI, File, HTTPException, Query, UploadFile, WebSocket,
                     WebSocketDisconnect)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from nltk.corpus import stopwords
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
from sklearn.decomposition import LatentDirichletAllocation
from sklearn.feature_extraction.text import CountVectorizer

from .agent import EngagementAgent

# --- NLTK Stopwords Download (Handles first-time setup) ---
try:
    stopwords.words('english')
except LookupError:
    print("Downloading NLTK stopwords...")
    nltk.download('stopwords')


# --- Lifespan Event Handler for Startup/Shutdown ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Handles application startup events. On startup, it creates a background
    task to simulate real-time forum activity.
    """
    print("Application startup: Starting background task for activity simulation.")
    task = asyncio.create_task(simulate_real_time_activity())
    yield
    print("Application shutdown.")


# --- App Initialization ---
app = FastAPI(
    title="Student Engagement Facilitator AI",
    description="An API for analyzing and enhancing student engagement in online forums.",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Data Loading & Agent Setup ---
DATA_FILE_PATH = Path(__file__).resolve().parent.parent / "data" / "sample_forum_data.json"
with open(DATA_FILE_PATH, "r") as f:
    forum_posts_data = json.load(f)["posts"]

engagement_agent = EngagementAgent()
active_connections: List[WebSocket] = []


# --- Helper Functions ---
def get_gamification_details(post_count: int, score: int) -> Dict[str, Any]:
    """Calculates points and assigns a badge based on engagement."""
    points = (post_count * 10) + int(score / 2)
    if points > 100:
        badge = "Engagement Pillar"
    elif points > 50:
        badge = "Active Contributor"
    elif points > 10:
        badge = "Discussion Starter"
    else:
        badge = "Newcomer"
    return {"points": points, "badge": badge}


def process_engagement_data() -> List[Dict[str, Any]]:
    """Processes raw data to generate a full engagement report with gamification."""
    student_posts: Dict[str, List[Dict]] = {}
    for post in forum_posts_data:
        student_id = post["student_id"]
        if student_id not in student_posts:
            student_posts[student_id] = []
        student_posts[student_id].append(post)

    full_report = []
    for student_id, posts in student_posts.items():
        analyzed_posts = [engagement_agent.analyze_single_post(
            p["content"]) for p in posts]
        overall_analysis = engagement_agent.get_overall_engagement_and_intervention(
            student_id, analyzed_posts)

        score = (
            (sum(p['relevance_score']
             for p in analyzed_posts) / len(posts) if posts else 0) +
            (sum(p['depth_score'] for p in analyzed_posts) / len(posts) if posts else 0)
        ) / 2 * 100

        gamification = get_gamification_details(len(posts), score)

        student_report = {
            "student_id": student_id,
            "post_count": len(posts),
            "engagement_score": round(score),
            "engagement_pattern": overall_analysis["engagement_pattern"],
            "ai_suggestion": overall_analysis["intervention_suggestion"],
            "latest_post": posts[-1]["content"] if posts else "No posts yet.",
            "points": gamification["points"],
            "badge": gamification["badge"],
            "posts": posts
        }
        full_report.append(student_report)

    full_report.sort(key=lambda x: x["points"], reverse=True)
    return full_report


def parse_csv_data(file_content: bytes) -> List[Dict[str, Any]]:
    """Parses CSV content into a list of post dictionaries, handling errors."""
    try:
        df = pd.read_csv(StringIO(file_content.decode('utf-8')))
        # Replace pandas NaN values with None, which becomes null in JSON
        df = df.where(pd.notnull(df), None)
        if not {'student_id', 'content'}.issubset(df.columns):
            raise HTTPException(
                status_code=400, detail="CSV must have 'student_id' and 'content' columns.")
        posts = df.to_dict(orient='records')
        for i, post in enumerate(posts):
            post['post_id'] = f"upload_csv_{i}"
        return posts
    except Exception as e:
        raise HTTPException(
            status_code=400, detail=f"Error parsing CSV file: {e}")


def parse_pdf_data(file_stream: bytes) -> List[Dict[str, Any]]:
    """Extracts text from a PDF and attempts to structure it."""
    posts = []
    try:
        doc = fitz.open(stream=file_stream, filetype="pdf")
        full_text = "".join(page.get_text() for page in doc)

        lines = full_text.strip().split('\n')
        for i, line in enumerate(lines):
            if ':' in line:
                parts = line.split(':', 1)
                student_id, content = parts[0].strip(), parts[1].strip()
                if student_id and content:
                    posts.append(
                        {"post_id": f"upload_pdf_{i}", "student_id": student_id, "content": content})
        if not posts:
            raise HTTPException(
                status_code=400, detail="Could not extract any valid 'student_id: content' pairs from the PDF.")
        return posts
    except Exception as e:
        raise HTTPException(
            status_code=400, detail=f"Error parsing PDF file: {e}")


# --- WebSocket & Real-time Simulation Logic ---
async def notify_clients():
    """Pushes the latest engagement report to all connected WebSocket clients."""
    if active_connections:
        report = process_engagement_data()
        for connection in active_connections:
            await connection.send_json(report)


@app.websocket("/ws/engagement-updates")
async def websocket_endpoint(websocket: WebSocket):
    """Handles WebSocket connections for real-time updates."""
    await websocket.accept()
    active_connections.append(websocket)
    try:
        await websocket.send_json(process_engagement_data())
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        active_connections.remove(websocket)


async def simulate_real_time_activity():
    """A background task that simulates new forum posts appearing over time."""
    await asyncio.sleep(5)
    student_ids = list(set(p["student_id"] for p in forum_posts_data))
    possible_posts = ["I agree!", "That's a great point.",
                      "I'm not sure I understand.", "Can you explain that further?"]

    while True:
        await asyncio.sleep(random.randint(10, 25))
        new_post = {
            "post_id": f"post_{len(forum_posts_data) + 1}",
            "student_id": random.choice(student_ids),
            "content": random.choice(possible_posts),
            "timestamp": "2025-09-21T12:00:00Z"
        }
        forum_posts_data.append(new_post)
        print(f"New activity simulated for {new_post['student_id']}. Notifying clients...")
        await notify_clients()


# --- REST API Endpoints ---
@app.post("/api/archive-data", summary="Archive the current forum data")
async def archive_data():
    """Saves a copy of the current data file with a timestamp and then resets it."""
    global forum_posts_data
    if not forum_posts_data:
        raise HTTPException(status_code=400, detail="No data to archive.")
    try:
        timestamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
        archive_file_path = DATA_FILE_PATH.parent / f"archive_{timestamp}.json"
        with open(DATA_FILE_PATH, "r") as f:
            current_data = json.load(f)
        with open(archive_file_path, "w") as f:
            json.dump(current_data, f, indent=2)
        with open(DATA_FILE_PATH, "w") as f:
            json.dump({"posts": []}, f, indent=2)
        forum_posts_data = []
        await notify_clients()
        return {"message": f"Data successfully archived to {archive_file_path.name} and reset."}
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Failed to archive data: {e}")


@app.delete("/api/delete-data", summary="Delete all forum data")
async def delete_data():
    """Deletes all posts from the main data file, resetting it to empty."""
    global forum_posts_data
    try:
        with open(DATA_FILE_PATH, "w") as f:
            json.dump({"posts": []}, f, indent=2)
        forum_posts_data = []
        await notify_clients()
        return {"message": "All data has been deleted."}
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Failed to delete data: {e}")


@app.get("/api/forum-analysis", summary="Perform topic modeling and trend analysis")
async def get_forum_analysis():
    """Analyzes all forum posts to identify key topics and their trends."""
    if not forum_posts_data:
        raise HTTPException(
            status_code=404, detail="No forum data available to analyze.")

    stop_words = set(stopwords.words('english'))
    documents = [post['content'] for post in forum_posts_data]
    def preprocess(text):
        text = text.lower()
        text = re.sub(r'\[.*?\]', '', text)
        text = re.sub(r'\s+', ' ', text)
        text = ' '.join(
            word for word in text.split() if word not in stop_words and len(word) > 2)
        return text
    processed_docs = [preprocess(doc) for doc in documents]
    
    if not any(processed_docs):
         raise HTTPException(status_code=400, detail="No analyzable content after preprocessing.")

    vectorizer = CountVectorizer(
        max_df=0.95, min_df=2, stop_words='english')
    try:
        tf = vectorizer.fit_transform(processed_docs)
    except ValueError:
        raise HTTPException(status_code=400, detail="Not enough data to build a vocabulary for analysis.")

    n_topics = min(4, len(vectorizer.get_feature_names_out()))
    if n_topics == 0:
        raise HTTPException(
            status_code=400, detail="Not enough vocabulary to determine topics.")

    lda = LatentDirichletAllocation(n_components=n_topics, random_state=42)
    lda.fit(tf)

    feature_names = vectorizer.get_feature_names_out()
    topics = []
    for topic_idx, topic in enumerate(lda.components_):
        top_words = [feature_names[i]
                     for i in topic.argsort()[:-6:-1]]  # Top 5 words
        topics.append(
            {"id": f"Topic {topic_idx + 1}", "keywords": top_words})

    topic_results = lda.transform(tf)
    dominant_topic = topic_results.argmax(axis=1)

    df = pd.DataFrame(forum_posts_data)
    df['topic'] = dominant_topic
    df['date'] = pd.to_datetime([p.get('timestamp', f'2025-09-{18 + i % 5}')
                               for i, p in enumerate(forum_posts_data)])

    topic_distribution = df['topic'].value_counts().sort_index()
    trend_data = df.groupby([df['date'].dt.date, 'topic']
                            ).size().unstack(fill_value=0)

    return {
        "topics": topics,
        "topic_distribution": {
            "labels": [f"Topic {i+1}" for i in topic_distribution.index],
            "data": topic_distribution.values.tolist()
        },
        "trend_data": {
            "dates": trend_data.index.astype(str).tolist(),
            "series": [{"name": f"Topic {i+1}", "data": trend_data[i].tolist()} for i in trend_data.columns]
        }
    }


@app.post("/api/upload-and-analyze", summary="Upload a file for engagement analysis")
async def upload_and_analyze_file(file: UploadFile = File(...)):
    """Accepts a file, appends data to the JSON store, and returns a report."""
    global forum_posts_data
    file_content = await file.read()
    if file.filename.endswith('.csv'):
        uploaded_posts = parse_csv_data(file_content)
    elif file.filename.endswith('.pdf'):
        uploaded_posts = parse_pdf_data(file_content)
    else:
        raise HTTPException(status_code=400, detail="Unsupported file type.")
    if not uploaded_posts:
        raise HTTPException(
            status_code=400, detail="No data could be processed.")
    try:
        with open(DATA_FILE_PATH, "r") as f:
            existing_data = json.load(f)
        existing_data["posts"].extend(uploaded_posts)
        with open(DATA_FILE_PATH, "w") as f:
            json.dump(existing_data, f, indent=2)
        forum_posts_data = existing_data["posts"]
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error saving data to file: {e}")
    return process_engagement_data()


@app.get("/api/engagement-report", summary="Get a snapshot of the engagement report")
async def get_engagement_report() -> List[Dict[str, Any]]:
    return process_engagement_data()


@app.get("/api/download-report", summary="Download engagement report as CSV or PDF")
async def download_report(format: str = Query("csv", enum=["csv", "pdf"])):
    """Generates and streams a downloadable engagement report."""
    report_data = process_engagement_data()
    if not report_data:
        return {"message": "No data available to export."}
    
    # Create a copy to avoid modifying the global data during the request
    export_data = [item.copy() for item in report_data]
    for item in export_data:
        item.pop('posts', None) # Remove detailed post history from export

    if not export_data:
        return {"message": "No data to export after processing."}

    if format == "csv":
        string_io = StringIO()
        headers = list(export_data[0].keys())
        writer = csv.DictWriter(string_io, fieldnames=headers)
        writer.writeheader()
        writer.writerows(export_data)
        string_io.seek(0)
        return StreamingResponse(string_io, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=engagement_report.csv"})

    if format == "pdf":
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter)
        headers = list(export_data[0].keys())
        table_data = [headers]
        for row in export_data:
            processed_row = [str(item)[:40] + '...' if isinstance(
                item, str) and len(str(item)) > 40 else str(item) for item in row.values()]
            table_data.append(processed_row)
        table = Table(table_data)
        style = TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ])
        table.setStyle(style)
        doc.build([table])
        buffer.seek(0)
        return StreamingResponse(buffer, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=engagement_report.pdf"})