Small on-device models, loaded only when someone adds a photo.
Each is an ONNX file packed with `scripts/pack-model.py`, because some hosts refuse to serve .onnx.

- `cutout.wasm`: U-2-Net (small, "u2netp"), Apache 2.0, https://github.com/xuebinqin/U-2-Net. Finds the garment in a photo.
- `garment.wasm`: MobileNetV2 features (ONNX Model Zoo, Apache 2.0) with our own classifier on top, trained on
  https://github.com/alexeygrigorev/clothing-dataset-small (CC0) and Hanger's own cut-outs. Suggests the type.
  On that dataset's 372 test photos the right kind is the first guess for 89% and in the first three for 98%.
