import contextlib
import importlib.metadata
import json
import sys

with contextlib.redirect_stdout(sys.stderr):
    from paddleocr import PaddleOCR

    ocr = PaddleOCR(
        text_detection_model_name="PP-OCRv5_mobile_det",
        text_recognition_model_name="PP-OCRv5_mobile_rec",
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
        device="cpu",
        enable_mkldnn=False,
        cpu_threads=2,
    )
    pages = list(ocr.predict(sys.argv[1]))

regions = []
for page in pages:
    for text, score, box in zip(page["rec_texts"], page["rec_scores"], page["rec_boxes"]):
        regions.append({"page": 1, "text": str(text), "confidence": float(score), "box": [int(value) for value in box]})

print(json.dumps({"engine": "paddleocr", "version": importlib.metadata.version("paddleocr"), "regions": regions}))
