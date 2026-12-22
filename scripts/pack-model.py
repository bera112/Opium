"""Packs a .onnx model into a valid, empty WebAssembly module (as a custom section named "model").
Hosts that only serve known web file types, claude.ai among them, refuse .onnx files.
Usage: python3 scripts/pack-model.py in.onnx out.wasm"""
import sys

def leb(n):
    out = b''
    while True:
        b, n = n & 127, n >> 7
        out += bytes([b | (128 if n else 0)])
        if not n:
            return out

data = open(sys.argv[1], 'rb').read()
body = leb(5) + b'model' + data
open(sys.argv[2], 'wb').write(b'\0asm\x01\0\0\0' + b'\0' + leb(len(body)) + body)
