# Wildlife Intrusion Detection & Animal Alert System

## Objective

The objective of this project is to **detect wildlife intrusion using AI and quickly alert nearby people and forest officials**. The system identifies the animal, provides a confidence score, obtains location information, and generates an SMS/mobile alert to reduce the response time during human-wildlife conflict.

The custom YOLO11 model currently supports:

**Cat | Dog | Tiger | Elephant**

## How It Works

```text
Camera / Image
      ↓
YOLO11 AI Model
      ↓
Animal Detection
      ↓
Species + Confidence
      ↓
Location + Time
      ↓
Risk / Alert Logic
      ↓
SMS / Mobile Notification
      ↓
Villagers / Forest Officials
```

1. A camera captures an animal image.
2. The **YOLO11 model** detects and identifies the animal.
3. The system returns the **species and confidence score**.
4. **GPS/location information** is attached to the detection.
5. The backend processes and stores the incident.
6. An **SMS or mobile notification** can be sent to the required users or officials.

## Key Technologies

- **YOLO11** — AI object-detection model used to detect animals.
- **Python + FastAPI** — Runs the trained AI model and provides prediction APIs.
- **Node.js + Express** — Handles backend logic, reports, and alerts.
- **PostgreSQL + PostGIS** — Stores incidents and supports location-based searches.
- **Android + CameraX** — Provides mobile camera monitoring.
- **GPS** — Provides latitude and longitude of the incident.
- **Firebase FCM** — Supports mobile push notifications.
- **AWS SNS / SmsManager** — Supports SMS alerts.
- **Docker** — Packages services for deployment.

## Technical Terms

**AI:** Technology that enables machines to perform intelligent tasks.

**Machine Learning:** AI technique where models learn patterns from training data.

**Computer Vision:** AI used to understand images and videos.

**YOLO:** “You Only Look Once”; a real-time object-detection model.

**Object Detection:** Identifies an object and its location in an image.

**Inference:** Running a trained model on a new image to make a prediction.

**Confidence Score:** How confident the model is about a particular detection.

**API:** Allows different software components to communicate.

**FastAPI:** Python framework used to expose the AI model as an API.

**PostGIS:** Geographic extension for PostgreSQL used for location/distance calculations.

**GPS:** Provides geographic coordinates.

## Summary

This project combines **AI animal detection, location tracking, backend processing, and automated alerts** into a wildlife early-warning prototype. Its purpose is to detect animal intrusion faster and provide useful information to people and authorities so they can respond quickly.

> **Prototype Note:** The custom YOLO model and the current Android ML Kit detection path are separate components. Full live-camera integration with the custom YOLO model is the intended final architecture.
