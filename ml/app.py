import io, json, os
from pathlib import Path
import httpx
import torch
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel, HttpUrl
from PIL import Image
from torchvision.models import mobilenet_v3_small
from torchvision.transforms import v2

app = FastAPI(title="Animal Alert Prediction API", version="1.0.0")
MODEL_PATH = Path(os.getenv("MODEL_PATH", "models/animal_classifier.pt"))
LABELS_PATH = Path(os.getenv("LABELS_PATH", "models/labels.json"))
transform = v2.Compose([v2.Resize((224,224)), v2.ToImage(), v2.ToDtype(torch.float32, scale=True),
                        v2.Normalize([.485,.456,.406],[.229,.224,.225])])
model = labels = None

def load_model():
    global model, labels
    if not MODEL_PATH.exists() or not LABELS_PATH.exists(): return False
    labels = json.loads(LABELS_PATH.read_text())
    model = mobilenet_v3_small(weights=None)
    model.classifier[3] = torch.nn.Linear(model.classifier[3].in_features, len(labels))
    model.load_state_dict(torch.load(MODEL_PATH, map_location="cpu", weights_only=True))
    model.eval()
    return True

load_model()

def predict(data: bytes):
    if model is None: raise HTTPException(503, "No trained model mounted. Run train.py first.")
    try: image = Image.open(io.BytesIO(data)).convert("RGB")
    except Exception as exc: raise HTTPException(400, "Invalid image") from exc
    with torch.inference_mode(): probabilities = model(transform(image).unsqueeze(0)).softmax(1)[0]
    values, indices = probabilities.topk(min(3, len(labels)))
    predictions = [{"species": labels[i], "confidence": round(float(v), 4)} for v, i in zip(values, indices)]
    return {"species": predictions[0]["species"], "confidence": predictions[0]["confidence"],
            "needsHumanReview": predictions[0]["confidence"] < .8, "alternatives": predictions[1:]}

class UrlInput(BaseModel): image_url: HttpUrl

@app.get("/health")
def health(): return {"status": "ok", "modelLoaded": model is not None}

@app.post("/predict")
async def predict_upload(file: UploadFile = File(...)):
    if file.content_type not in {"image/jpeg","image/png","image/webp"}: raise HTTPException(415, "JPEG, PNG or WebP required")
    data = await file.read(10 * 1024 * 1024 + 1)
    if len(data) > 10 * 1024 * 1024: raise HTTPException(413, "Image exceeds 10 MB")
    return predict(data)

@app.post("/predict-url")
async def predict_url(body: UrlInput):
    # Production deployments should additionally allow-list their own storage hostname.
    async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
        response = await client.get(str(body.image_url))
    if response.status_code != 200: raise HTTPException(400, "Unable to download image")
    if len(response.content) > 10 * 1024 * 1024: raise HTTPException(413, "Image exceeds 10 MB")
    return predict(response.content)

