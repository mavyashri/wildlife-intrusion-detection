import argparse, json, random
from pathlib import Path
import torch
from torch import nn
from torch.utils.data import DataLoader
from torchvision import datasets
from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

def main():
    parser = argparse.ArgumentParser(description="Train Animal Alert image classifier")
    parser.add_argument("--data", default="data")
    parser.add_argument("--output", default="models")
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=16)
    args = parser.parse_args()
    torch.manual_seed(42); random.seed(42)
    weights = MobileNet_V3_Small_Weights.DEFAULT
    train = datasets.ImageFolder(Path(args.data)/"train", transform=weights.transforms())
    val = datasets.ImageFolder(Path(args.data)/"val", transform=weights.transforms())
    if train.classes != val.classes: raise ValueError("Train and validation class folders must match")
    train_loader = DataLoader(train, batch_size=args.batch_size, shuffle=True, num_workers=2)
    val_loader = DataLoader(val, batch_size=args.batch_size, num_workers=2)
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    model = mobilenet_v3_small(weights=weights)
    for parameter in model.features.parameters(): parameter.requires_grad = False
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, len(train.classes)); model.to(device)
    optimizer = torch.optim.AdamW(model.classifier.parameters(), lr=1e-3)
    loss_fn = nn.CrossEntropyLoss(); best = 0
    output = Path(args.output); output.mkdir(parents=True, exist_ok=True)
    for epoch in range(args.epochs):
        model.train()
        for images, targets in train_loader:
            images, targets = images.to(device), targets.to(device); optimizer.zero_grad()
            loss_fn(model(images), targets).backward(); optimizer.step()
        model.eval(); correct = total = 0
        with torch.inference_mode():
            for images, targets in val_loader:
                predicted = model(images.to(device)).argmax(1).cpu(); correct += int((predicted == targets).sum()); total += len(targets)
        accuracy = correct / max(total, 1); print(f"epoch={epoch+1} validation_accuracy={accuracy:.4f}")
        if accuracy >= best: best = accuracy; torch.save(model.state_dict(), output/"animal_classifier.pt")
    (output/"labels.json").write_text(json.dumps(train.classes, indent=2))
    (output/"metrics.json").write_text(json.dumps({"validation_accuracy": best, "classes": train.classes}, indent=2))

if __name__ == "__main__": main()

